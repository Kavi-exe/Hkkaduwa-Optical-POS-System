import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { generateInvoiceNumber } from '../utils/invoiceNumber';

export const invoiceRouter = Router();

invoiceRouter.use(authenticate);

invoiceRouter.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const {
      search, status, startDate, endDate,
      page = '1', limit = '20',
    } = req.query;

    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
    const take = parseInt(limit as string);

    const where: any = {};

    if (search) {
      where.OR = [
        { invoiceNumber: { contains: search as string } },
        { customer: { name: { contains: search as string } } },
      ];
    }
    if (status) where.status = status;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate as string);
      if (endDate) where.createdAt.lte = new Date(endDate as string + 'T23:59:59.999Z');
    }

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: {
          user: { select: { fullName: true, username: true } },
          customer: { select: { name: true, phone: true } },
          items: true,
        },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoice.count({ where }),
    ]);

    res.json({
      invoices,
      pagination: {
        total,
        page: parseInt(page as string),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    console.error('Invoices fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

invoiceRouter.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        user: { select: { fullName: true, username: true } },
        customer: true,
        items: { include: { product: true } },
      },
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    res.json(invoice);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
});

invoiceRouter.get('/number/:invoiceNumber', async (req: AuthRequest, res: Response) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { invoiceNumber: req.params.invoiceNumber },
      include: {
        user: { select: { fullName: true, username: true } },
        customer: true,
        items: { include: { product: true } },
      },
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    res.json(invoice);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
});

invoiceRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { customerId, items, discount = 0, tax = 0, cashReceived, paymentMethod, notes, customerName } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Invoice must have at least one item' });
    }

    const invoiceNumber = await generateInvoiceNumber();

    let subtotal = 0;
    const invoiceItemsData = [];

    for (const item of items) {
      const product = await prisma.product.findUnique({ where: { id: item.productId } });

      if (!product) {
        return res.status(400).json({ error: `Product ID ${item.productId} not found` });
      }

      if (product.stockQuantity < item.quantity) {
        return res.status(400).json({
          error: `Insufficient stock for ${product.name}. Available: ${product.stockQuantity}, Requested: ${item.quantity}`,
        });
      }

      const unitPrice = product.discountPrice || product.sellingPrice;
      const itemDiscount = item.discount || 0;
      const totalPrice = (unitPrice * item.quantity) - itemDiscount;
      subtotal += totalPrice;

      invoiceItemsData.push({
        productId: product.id,
        productName: product.name,
        quantity: item.quantity,
        unitPrice,
        discount: itemDiscount,
        totalPrice,
      });
    }

    const grandTotal = subtotal - discount + tax;
    const balance = cashReceived ? cashReceived - grandTotal : null;

    let finalCustomerId = customerId || null;

    if (customerName && !customerId) {
      const customer = await prisma.customer.create({ data: { name: customerName } });
      finalCustomerId = customer.id;
    }

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber,
        userId: req.user!.id,
        customerId: finalCustomerId,
        subtotal,
        discount,
        tax,
        grandTotal,
        cashReceived: cashReceived || null,
        balance,
        paymentMethod: paymentMethod || 'cash',
        notes,
        status: 'completed',
        items: {
          create: invoiceItemsData,
        },
      },
      include: {
        items: true,
        user: { select: { fullName: true } },
        customer: true,
      },
    });

    // Update stock and create inventory transactions
    for (const item of invoiceItemsData) {
      await prisma.product.update({
        where: { id: item.productId },
        data: {
          stockQuantity: { decrement: item.quantity },
          status: 'available',
        },
      });

      await prisma.inventoryTransaction.create({
        data: {
          productId: item.productId,
          type: 'sale',
          quantity: -item.quantity,
          reference: invoiceNumber,
          notes: `Sale invoice ${invoiceNumber}`,
        },
      });

      // Check if product is now out of stock
      const updatedProduct = await prisma.product.findUnique({ where: { id: item.productId } });
      if (updatedProduct && updatedProduct.stockQuantity <= 0) {
        await prisma.product.update({
          where: { id: item.productId },
          data: { status: 'out_of_stock' },
        });
      }
    }

    // Create revenue log
    await prisma.revenueLog.create({
      data: {
        date: new Date(),
        amount: grandTotal,
        type: 'sale',
        invoiceId: invoice.id,
        description: `Sale from invoice ${invoiceNumber}`,
      },
    });

    res.status(201).json(invoice);
  } catch (error) {
    console.error('Invoice create error:', error);
    res.status(500).json({ error: 'Failed to create invoice' });
  }
});

invoiceRouter.put('/:id/refund', async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    if (invoice.status === 'refunded') {
      return res.status(400).json({ error: 'Invoice already refunded' });
    }

    // Restore stock
    for (const item of invoice.items) {
      await prisma.product.update({
        where: { id: item.productId },
        data: {
          stockQuantity: { increment: item.quantity },
          status: 'available',
        },
      });

      await prisma.inventoryTransaction.create({
        data: {
          productId: item.productId,
          type: 'refund',
          quantity: item.quantity,
          reference: invoice.invoiceNumber,
          notes: `Refund for invoice ${invoice.invoiceNumber}`,
        },
      });
    }

    await prisma.invoice.update({
      where: { id },
      data: { status: 'refunded' },
    });

    await prisma.revenueLog.create({
      data: {
        date: new Date(),
        amount: -invoice.grandTotal,
        type: 'refund',
        invoiceId: invoice.id,
        description: `Refund for invoice ${invoice.invoiceNumber}`,
      },
    });

    res.json({ message: 'Invoice refunded successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to refund invoice' });
  }
});

invoiceRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const invoice = await prisma.invoice.findUnique({ where: { id } });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    await prisma.invoice.delete({ where: { id } });
    res.json({ message: 'Invoice deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete invoice' });
  }
});
