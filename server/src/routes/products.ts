import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { upload } from '../utils/upload';

export const productRouter = Router();

productRouter.use(authenticate);

productRouter.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { search, category, brand, status, page = '1', limit = '20' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
    const take = parseInt(limit as string);

    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search as string } },
        { itemNumber: { contains: search as string } },
        { barcode: { contains: search as string } },
      ];
    }
    if (category) where.category = category;
    if (brand) where.brand = brand;
    if (status) where.status = status;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.product.count({ where }),
    ]);

    res.json({
      products,
      pagination: {
        total,
        page: parseInt(page as string),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    console.error('Products fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

productRouter.get('/low-stock', async (_req: AuthRequest, res: Response) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: { stockQuantity: 'asc' },
      take: 50,
    });
    const lowStock = products.filter((p) => p.stockQuantity <= p.reorderLevel);
    res.json(lowStock);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch low stock products' });
  }
});

productRouter.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const product = await prisma.product.findUnique({ where: { id } });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(product);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

productRouter.get('/barcode/:barcode', async (req: AuthRequest, res: Response) => {
  try {
    const product = await prisma.product.findUnique({
      where: { barcode: req.params.barcode },
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(product);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

productRouter.post('/', authorize('admin'), upload.single('image'), async (req: AuthRequest, res: Response) => {
  try {
    const {
      itemNumber, barcode, name, category, brand, sellingPrice,
      discountPrice, costPrice, stockQuantity, reorderLevel, description, status,
    } = req.body;

    if (!itemNumber || !name || !category || !brand || !sellingPrice || !costPrice) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const existing = await prisma.product.findUnique({ where: { itemNumber } });
    if (existing) {
      return res.status(400).json({ error: 'Item number already exists' });
    }

    if (barcode) {
      const existingBarcode = await prisma.product.findUnique({ where: { barcode } });
      if (existingBarcode) {
        return res.status(400).json({ error: 'Barcode already exists' });
      }
    }

    const image = req.file ? `/uploads/${req.file.filename}` : null;

    const product = await prisma.product.create({
      data: {
        itemNumber,
        barcode: barcode || null,
        name,
        category,
        brand,
        sellingPrice: parseFloat(sellingPrice),
        discountPrice: discountPrice ? parseFloat(discountPrice) : null,
        costPrice: parseFloat(costPrice),
        stockQuantity: parseInt(stockQuantity || '0'),
        reorderLevel: parseInt(reorderLevel || '5'),
        image,
        description: description || null,
        status: status || (parseInt(stockQuantity || '0') > 0 ? 'available' : 'out_of_stock'),
      },
    });

    res.status(201).json(product);
  } catch (error) {
    console.error('Product create error:', error);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

productRouter.put('/:id', authorize('admin'), upload.single('image'), async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const {
      itemNumber, barcode, name, category, brand, sellingPrice,
      discountPrice, costPrice, stockQuantity, reorderLevel, description, status,
    } = req.body;

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Product not found' });
    }

    if (itemNumber && itemNumber !== existing.itemNumber) {
      const dup = await prisma.product.findUnique({ where: { itemNumber } });
      if (dup) return res.status(400).json({ error: 'Item number already exists' });
    }

    if (barcode && barcode !== existing.barcode) {
      const dup = await prisma.product.findUnique({ where: { barcode } });
      if (dup) return res.status(400).json({ error: 'Barcode already exists' });
    }

    const image = req.file ? `/uploads/${req.file.filename}` : existing.image;

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(itemNumber && { itemNumber }),
        ...(barcode !== undefined && { barcode: barcode || null }),
        ...(name && { name }),
        ...(category && { category }),
        ...(brand && { brand }),
        ...(sellingPrice && { sellingPrice: parseFloat(sellingPrice) }),
        ...(discountPrice !== undefined && { discountPrice: discountPrice ? parseFloat(discountPrice) : null }),
        ...(costPrice && { costPrice: parseFloat(costPrice) }),
        ...(stockQuantity !== undefined && { stockQuantity: parseInt(stockQuantity) }),
        ...(reorderLevel && { reorderLevel: parseInt(reorderLevel) }),
        ...(image && { image }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
      },
    });

    res.json(product);
  } catch (error) {
    console.error('Product update error:', error);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

productRouter.delete('/:id', authorize('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const product = await prisma.product.findUnique({ where: { id } });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    await prisma.product.delete({ where: { id } });
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete product' });
  }
});
