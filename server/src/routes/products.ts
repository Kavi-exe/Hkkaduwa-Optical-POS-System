import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { upload, discardFailedUploads, removeUploadedFile } from '../utils/upload';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { parsePagination, paginationMeta } from '../utils/pagination';
import { createProductSchema, updateProductSchema } from '../utils/schemas';
import { logAudit } from '../middleware/audit';

export const productRouter = Router();

productRouter.use(authenticate);

productRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { search, category, brand, status } = req.query;
    const pagination = parsePagination(req.query as Record<string, unknown>);

    const where: Record<string, unknown> = { storeId: req.user!.storeId };

    if (search && typeof search === 'string') {
      where.OR = [
        { name: { contains: search } },
        { itemNumber: { contains: search } },
        { barcode: { contains: search } },
      ];
    }
    if (category) where.category = String(category);
    if (brand) where.brand = String(brand);
    if (status && status !== 'low_stock') where.status = String(status);

    const baseProducts = await prisma.product.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    let products = baseProducts;
    if (status === 'low_stock') {
      products = baseProducts.filter((product) => product.status !== 'out_of_stock' && product.stockQuantity <= product.reorderLevel);
    }

    const total = products.length;
    const paginatedProducts = products.slice(pagination.skip, pagination.skip + pagination.take);

    res.json({ products: paginatedProducts, pagination: paginationMeta(pagination, total) });
  })
);

productRouter.get(
  '/low-stock',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const products = await prisma.product.findMany({
      where: { storeId: req.user!.storeId, status: { not: 'out_of_stock' } },
      orderBy: { stockQuantity: 'asc' },
    });
    const lowStock = products.filter((p) => p.stockQuantity <= p.reorderLevel);
    res.json(lowStock);
  })
);

productRouter.get(
  '/barcode/:barcode',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const product = await prisma.product.findFirst({
      where: { storeId: req.user!.storeId, barcode: req.params.barcode },
    });
    if (!product) throw new ApiError(404, 'Product not found');
    res.json(product);
  })
);

productRouter.get(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const product = await prisma.product.findFirst({
      where: { id, storeId: req.user!.storeId },
    });
    if (!product) throw new ApiError(404, 'Product not found');
    res.json(product);
  })
);

productRouter.post(
  '/',
  authorize('admin'),
  upload.single('image'),
  discardFailedUploads,
  validate(createProductSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const data = req.body;

    const existing = await prisma.product.findUnique({
      where: { storeId_itemNumber: { storeId, itemNumber: data.itemNumber } },
    });
    if (existing) throw new ApiError(400, 'Item number already exists.');

    if (data.barcode) {
      const dup = await prisma.product.findUnique({
        where: { storeId_barcode: { storeId, barcode: data.barcode } },
      });
      if (dup) throw new ApiError(400, 'Barcode already exists.');
    }

    const stockQuantity = data.stockQuantity ?? 0;
    const product = await prisma.product.create({
      data: {
        storeId,
        itemNumber: data.itemNumber,
        barcode: data.barcode || null,
        name: data.name,
        category: data.category,
        brand: data.brand,
        sellingPrice: data.sellingPrice,
        discountPrice: data.discountPrice ?? null,
        costPrice: data.costPrice,
        stockQuantity,
        reorderLevel: data.reorderLevel ?? 5,
        image: req.file ? `/uploads/${req.file.filename}` : null,
        description: data.description ?? null,
        status: data.status || (stockQuantity > 0 ? 'available' : 'out_of_stock'),
      },
    });

    if (stockQuantity > 0) {
      await prisma.inventoryTransaction.create({
        data: {
          storeId,
          productId: product.id,
          type: 'stock_in',
          quantity: stockQuantity,
          reference: 'initial',
          notes: 'Initial stock on product creation',
        },
      });
    }

    await logAudit({ storeId, userId: req.user!.id, action: 'product.create', entityType: 'product', entityId: product.id, details: { itemNumber: product.itemNumber } });

    res.status(201).json(product);
  })
);

productRouter.put(
  '/:id',
  authorize('admin'),
  upload.single('image'),
  discardFailedUploads,
  validate(updateProductSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;
    const data = req.body;

    const existing = await prisma.product.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'Product not found');

    if (data.itemNumber && data.itemNumber !== existing.itemNumber) {
      const dup = await prisma.product.findUnique({
        where: { storeId_itemNumber: { storeId, itemNumber: data.itemNumber } },
      });
      if (dup) throw new ApiError(400, 'Item number already exists.');
    }
    if (data.barcode && data.barcode !== existing.barcode) {
      const dup = await prisma.product.findUnique({
        where: { storeId_barcode: { storeId, barcode: data.barcode } },
      });
      if (dup) throw new ApiError(400, 'Barcode already exists.');
    }

    const image = req.file ? `/uploads/${req.file.filename}` : existing.image;

    const stockQuantity = data.stockQuantity !== undefined ? data.stockQuantity : existing.stockQuantity;

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(data.itemNumber !== undefined && { itemNumber: data.itemNumber }),
        ...(data.barcode !== undefined && { barcode: data.barcode || null }),
        ...(data.name !== undefined && { name: data.name }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.brand !== undefined && { brand: data.brand }),
        ...(data.sellingPrice !== undefined && { sellingPrice: data.sellingPrice }),
        ...(data.discountPrice !== undefined && { discountPrice: data.discountPrice ?? null }),
        ...(data.costPrice !== undefined && { costPrice: data.costPrice }),
        ...(data.stockQuantity !== undefined && { stockQuantity }),
        ...(data.reorderLevel !== undefined && { reorderLevel: data.reorderLevel }),
        ...(image && { image }),
        ...(data.description !== undefined && { description: data.description ?? null }),
        status: data.status || (stockQuantity > 0 ? 'available' : 'out_of_stock'),
      },
    });

    // Replace the old image only after the update succeeded.
    if (req.file && existing.image) {
      removeUploadedFile(existing.image);
    }

    if (data.stockQuantity !== undefined && data.stockQuantity !== existing.stockQuantity) {
      const delta = data.stockQuantity - existing.stockQuantity;
      if (delta !== 0) {
        await prisma.inventoryTransaction.create({
          data: {
            storeId,
            productId: product.id,
            type: delta > 0 ? 'stock_adjust' : 'stock_adjust',
            quantity: delta,
            reference: 'manual',
            notes: 'Stock adjusted during product update',
          },
        });
      }
    }

    await logAudit({ storeId, userId: req.user!.id, action: 'product.update', entityType: 'product', entityId: product.id, details: { itemNumber: product.itemNumber } });

    res.json(product);
  })
);

productRouter.delete(
  '/:id',
  authorize('admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;

    const product = await prisma.product.findFirst({ where: { id, storeId } });
    if (!product) throw new ApiError(404, 'Product not found');

    const usedInInvoices = await prisma.invoiceItem.count({ where: { productId: id } });
    if (usedInInvoices > 0) {
      throw new ApiError(400, 'Cannot delete a product that appears on invoices. Set it to out of stock instead.');
    }

    // Remove the product's own bookkeeping rows (initial stock in, adjustments).
    await prisma.$transaction([
      prisma.inventoryTransaction.deleteMany({ where: { productId: id } }),
      prisma.product.delete({ where: { id } }),
    ]);
    await logAudit({ storeId, userId: req.user!.id, action: 'product.delete', entityType: 'product', entityId: id, details: { itemNumber: product.itemNumber } });
    removeUploadedFile(product.image);

    res.json({ message: 'Product deleted.' });
  })
);
