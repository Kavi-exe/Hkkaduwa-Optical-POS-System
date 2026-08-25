import { Router, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { parsePagination, paginationMeta } from '../utils/pagination';
import { createInvoiceSchema } from '../utils/schemas';
import { round2 } from '../utils/money';
import { generateInvoiceNumber } from '../utils/invoiceNumber';
import { logAudit } from '../middleware/audit';

export const invoiceRouter = Router();

invoiceRouter.use(authenticate);

/** Set a product's status from its current stock level. */
async function syncProductStatus(tx: Prisma.TransactionClient, productId: number) {
  const product = await tx.product.findUnique({ where: { id: productId }, select: { id: true, stockQuantity: true, status: true } });
  if (!product) return;
  const nextStatus = product.stockQuantity > 0 ? 'available' : 'out_of_stock';
  if (nextStatus !== product.status) {
    await tx.product.update({ where: { id: productId }, data: { status: nextStatus } });
  }
}

function invoiceWhere(req: AuthRequest) {
  return { storeId: req.user!.storeId } as const;
}

invoiceRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { search, status, startDate, endDate } = req.query;
    const pagination = parsePagination(req.query as Record<string, unknown>);

    const where: Prisma.InvoiceWhereInput = { ...invoiceWhere(req) };
    if (search && typeof search === 'string') {
      where.OR = [
        { invoiceNumber: { contains: search } },
        { customer: { name: { contains: search } } },
      ];
    }
    if (status) where.status = String(status);
    if (startDate || endDate) {
      const range: Prisma.DateTimeFilter = {};
      if (startDate && typeof startDate === 'string') range.gte = new Date(startDate);
      if (endDate && typeof endDate === 'string') range.lte = new Date(`${endDate}T23:59:59.999Z`);
      where.createdAt = range;
    }
    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: {
          user: { select: { fullName: true, username: true } },
          customer: { select: { name: true, phone: true } },
          items: true,
        },
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoice.count({ where }),
    ]);

    res.json({ invoices, pagination: paginationMeta(pagination, total) });
  })
);

invoiceRouter.get(
  '/number/:invoiceNumber',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const invoice = await prisma.invoice.findFirst({
      where: { ...invoiceWhere(req), invoiceNumber: req.params.invoiceNumber },
      include: {
        user: { select: { fullName: true, username: true } },
        customer: true,
        items: { include: { product: true } },
      },
    });
    if (!invoice) throw new ApiError(404, 'Invoice not found');
    res.json(invoice);
  })
);

invoiceRouter.get(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const invoice = await prisma.invoice.findFirst({
      where: { id, ...invoiceWhere(req) },
      include: {
        user: { select: { fullName: true, username: true } },
        customer: true,
        items: { include: { product: true } },
      },
    });
    if (!invoice) throw new ApiError(404, 'Invoice not found');
    res.json(invoice);
  })
);

invoiceRouter.post(
  '/',
  validate(createInvoiceSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const { customerId, customerName, items, discount, cashReceived, paymentMethod, notes } = req.body;

    const store = await prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, taxEnabled: true, taxRate: true },
    });
    if (!store) throw new ApiError(403, 'Store account not found.');

    if (customerId) {
      const customer = await prisma.customer.findFirst({ where: { id: customerId, storeId } });
      if (!customer) throw new ApiError(400, 'Selected customer not found in this store.');
    }

    // Resolve or create the walk-in customer inside the transaction.
    let finalCustomerId: number | null = customerId ?? null;

    const invoice = await prisma.$transaction(
      async (tx) => {
        // Prices, stock checks and decrements all happen inside the
        // transaction so two concurrent requests cannot oversell.
        const products = await tx.product.findMany({
          where: { id: { in: items.map((i: { productId: number }) => i.productId) }, storeId },
        });
        const productMap = new Map(products.map((p) => [p.id, p]));

        let subtotal = 0;
        let itemDiscountTotal = 0;
        const invoiceItemsData: Array<{
          productId: number;
          productName: string;
          quantity: number;
          unitPrice: number;
          discount: number;
          totalPrice: number;
        }> = [];

        for (const item of items as Array<{ productId: number; quantity: number; discount: number }>) {
          const product = productMap.get(item.productId);
          if (!product) throw new ApiError(400, `Product ID ${item.productId} does not exist in this store.`);
          if (product.stockQuantity < item.quantity) {
            throw new ApiError(
              400,
              `Insufficient stock for ${product.name}. Available: ${product.stockQuantity}, requested: ${item.quantity}.`
            );
          }

          const unitPrice = product.discountPrice ?? product.sellingPrice;
          const itemDiscount = round2(Math.min(item.discount, unitPrice * item.quantity));
          const totalPrice = round2(unitPrice * item.quantity - itemDiscount);

          subtotal = round2(subtotal + totalPrice);
          itemDiscountTotal = round2(itemDiscountTotal + itemDiscount);

          invoiceItemsData.push({
            productId: product.id,
            productName: product.name,
            quantity: item.quantity,
            unitPrice,
            discount: itemDiscount,
            totalPrice,
          });
        }

        const invoiceDiscount = round2(Math.min(Math.max(discount, 0), subtotal));
        const tax = store.taxEnabled ? round2((subtotal * store.taxRate) / 100) : 0;
        const grandTotal = round2(subtotal - invoiceDiscount + tax);

        const invoiceNumber = await generateInvoiceNumber(tx, storeId);

        if (customerName && !finalCustomerId) {
          const customer = await tx.customer.create({ data: { storeId, name: customerName } });
          finalCustomerId = customer.id;
        }

        const created = await tx.invoice.create({
          data: {
            storeId,
            invoiceNumber,
            userId: req.user!.id,
            customerId: finalCustomerId,
            subtotal,
            discount: invoiceDiscount,
            itemDiscount: itemDiscountTotal,
            tax,
            grandTotal,
            cashReceived: cashReceived ?? null,
            balance: cashReceived !== undefined && cashReceived !== null ? round2(cashReceived - grandTotal) : null,
            paymentMethod,
            notes: notes ?? null,
            status: 'completed',
            items: { create: invoiceItemsData },
          },
          include: { items: true },
        });

        for (const item of invoiceItemsData) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stockQuantity: { decrement: item.quantity } },
          });
          await syncProductStatus(tx, item.productId);

          await tx.inventoryTransaction.create({
            data: {
              storeId,
              productId: item.productId,
              type: 'sale',
              quantity: -item.quantity,
              reference: invoiceNumber,
              notes: `Sale invoice ${invoiceNumber}`,
            },
          });
        }

        await tx.revenueLog.create({
          data: {
            storeId,
            date: new Date(),
            amount: grandTotal,
            type: 'sale',
            invoiceId: created.id,
            description: `Sale from invoice ${invoiceNumber}`,
          },
        });

        return created;
      },
      { timeout: 15000 }
    );

    await logAudit({
      storeId,
      userId: req.user!.id,
      action: 'invoice.create',
      entityType: 'invoice',
      entityId: invoice.id,
      details: { invoiceNumber: invoice.invoiceNumber, grandTotal: invoice.grandTotal },
    });

    const result = await prisma.invoice.findUnique({
      where: { id: invoice.id },
      include: {
        items: true,
        user: { select: { fullName: true } },
        customer: true,
      },
    });

    res.status(201).json(result);
  })
);

invoiceRouter.put(
  '/:id/refund',
  authorize('admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;

    const invoice = await prisma.invoice.findFirst({
      where: { id, storeId },
      include: { items: true },
    });
    if (!invoice) throw new ApiError(404, 'Invoice not found');
    if (invoice.status === 'refunded') throw new ApiError(400, 'Invoice already refunded.');
    if (invoice.status !== 'completed') throw new ApiError(400, 'Only completed invoices can be refunded.');

    await prisma.$transaction(
      async (tx) => {
        for (const item of invoice.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stockQuantity: { increment: item.quantity } },
          });
          await syncProductStatus(tx, item.productId);

          await tx.inventoryTransaction.create({
            data: {
              storeId,
              productId: item.productId,
              type: 'refund',
              quantity: item.quantity,
              reference: invoice.invoiceNumber,
              notes: `Refund for invoice ${invoice.invoiceNumber}`,
            },
          });
        }

        await tx.invoice.update({ where: { id }, data: { status: 'refunded' } });

        await tx.revenueLog.create({
          data: {
            storeId,
            date: new Date(),
            amount: -invoice.grandTotal,
            type: 'refund',
            invoiceId: invoice.id,
            description: `Refund for invoice ${invoice.invoiceNumber}`,
          },
        });
      },
      { timeout: 15000 }
    );

    await logAudit({ storeId, userId: req.user!.id, action: 'invoice.refund', entityType: 'invoice', entityId: id, details: { invoiceNumber: invoice.invoiceNumber } });

    res.json({ message: 'Invoice refunded.' });
  })
);

invoiceRouter.delete(
  '/:id',
  authorize('admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;

    const invoice = await prisma.invoice.findFirst({
      where: { id, storeId },
      include: { items: true },
    });
    if (!invoice) throw new ApiError(404, 'Invoice not found');

    await prisma.$transaction(async (tx) => {
      if (invoice.status === 'completed') {
        for (const item of invoice.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stockQuantity: { increment: item.quantity } },
          });
          await syncProductStatus(tx, item.productId);
        }
      }
      await tx.inventoryTransaction.deleteMany({ where: { storeId, reference: invoice.invoiceNumber } });
      await tx.revenueLog.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.delete({ where: { id } });
    });

    await logAudit({ storeId, userId: req.user!.id, action: 'invoice.delete', entityType: 'invoice', entityId: id, details: { invoiceNumber: invoice.invoiceNumber } });

    res.json({ message: 'Invoice deleted.' });
  })
);
