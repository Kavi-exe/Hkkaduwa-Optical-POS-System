import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';
import { round2 } from '../utils/money';

export const reportRouter = Router();

reportRouter.use(authenticate);
reportRouter.use(authorize('admin'));

const STATUS_COMPLETED = 'completed';

reportRouter.get(
  '/daily',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { date } = req.query;
    const queryDate = date ? new Date(date as string) : new Date();
    const start = new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate());
    const end = new Date(start.getTime() + 86400000);

    const invoices = await prisma.invoice.findMany({
      where: { storeId: req.user!.storeId, createdAt: { gte: start, lt: end }, status: STATUS_COMPLETED },
      include: { items: true, user: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const totalRevenue = round2(invoices.reduce((s, i) => s + i.grandTotal, 0));
    const summary = {
      totalSales: invoices.length,
      totalRevenue,
      totalDiscount: round2(invoices.reduce((s, i) => s + i.discount, 0)),
      totalItemDiscount: round2(invoices.reduce((s, i) => s + i.itemDiscount, 0)),
      totalTax: round2(invoices.reduce((s, i) => s + i.tax, 0)),
      averageSale: invoices.length > 0 ? round2(totalRevenue / invoices.length) : 0,
    };

    res.json({ invoices, summary, date: start.toISOString().split('T')[0] });
  })
);

reportRouter.get(
  '/monthly',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { year, month } = req.query;
    const now = new Date();
    const y = parseInt(year as string) || now.getFullYear();
    const m = parseInt(month as string) || now.getMonth() + 1;

    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0, 23, 59, 59, 999);

    const invoices = await prisma.invoice.findMany({
      where: { storeId: req.user!.storeId, createdAt: { gte: start, lt: end }, status: STATUS_COMPLETED },
      include: { items: true, user: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const totalRevenue = round2(invoices.reduce((s, i) => s + i.grandTotal, 0));
    const daysInMonth = new Date(y, m, 0).getDate();
    const summary = {
      totalSales: invoices.length,
      totalRevenue,
      totalDiscount: round2(invoices.reduce((s, i) => s + i.discount, 0)),
      totalItemDiscount: round2(invoices.reduce((s, i) => s + i.itemDiscount, 0)),
      averageDailySale: invoices.length > 0 ? round2(totalRevenue / daysInMonth) : 0,
    };

    res.json({ invoices, summary, month: `${y}-${m.toString().padStart(2, '0')}` });
  })
);

reportRouter.get(
  '/inventory',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const products = await prisma.product.findMany({
      where: { storeId: req.user!.storeId },
      orderBy: { stockQuantity: 'asc' },
    });

    const summary = {
      totalProducts: products.length,
      totalValue: round2(products.reduce((s, p) => s + p.costPrice * p.stockQuantity, 0)),
      lowStockCount: products.filter((p) => p.stockQuantity <= p.reorderLevel && p.stockQuantity > 0).length,
      outOfStockCount: products.filter((p) => p.stockQuantity === 0).length,
      availableCount: products.filter((p) => p.stockQuantity > p.reorderLevel).length,
    };

    res.json({ products, summary });
  })
);

reportRouter.get(
  '/profit',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate as string) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate ? new Date(`${endDate as string}T23:59:59.999Z`) : new Date();

    const items = await prisma.invoiceItem.findMany({
      where: {
        invoice: { storeId: req.user!.storeId, createdAt: { gte: start, lte: end }, status: STATUS_COMPLETED },
      },
      include: {
        product: { select: { costPrice: true, name: true } },
        invoice: { select: { discount: true } },
      },
    });

    let totalRevenue = 0;
    let totalCost = 0;
    const productProfits: Record<number, { name: string; revenue: number; cost: number; profit: number; quantity: number }> = {};

    // Group items per invoice so the invoice-level discount can be apportioned
    // across the items it belongs to.
    const byInvoice = new Map<number, (typeof items)[number][]>();
    for (const item of items) {
      const group = byInvoice.get(item.invoiceId);
      if (group) group.push(item);
      else byInvoice.set(item.invoiceId, [item]);
    }

    for (const group of byInvoice.values()) {
      const invoiceDiscount = group[0].invoice.discount;
      const lineTotal = group.reduce((s, i) => s + i.totalPrice, 0);

      for (const item of group) {
        const share = lineTotal > 0 ? round2((item.totalPrice / lineTotal) * invoiceDiscount) : 0;
        const revenue = round2(item.totalPrice - share);
        const cost = item.product.costPrice * item.quantity;
        totalRevenue = round2(totalRevenue + revenue);
        totalCost = round2(totalCost + cost);

        const entry = (productProfits[item.productId] ??= { name: item.product.name, revenue: 0, cost: 0, profit: 0, quantity: 0 });
        entry.revenue = round2(entry.revenue + revenue);
        entry.cost = round2(entry.cost + cost);
        entry.quantity += item.quantity;
        entry.profit = round2(entry.profit + (revenue - cost));
      }
    }

    const totalProfit = round2(totalRevenue - totalCost);

    res.json({
      totalRevenue,
      totalCost,
      totalProfit,
      profitMargin: totalRevenue > 0 ? round2((totalProfit / totalRevenue) * 100) : 0,
      productProfits: Object.values(productProfits).sort((a, b) => b.profit - a.profit),
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    });
  })
);

reportRouter.get(
  '/products',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate as string) : new Date(0);
    const end = endDate ? new Date(`${endDate as string}T23:59:59.999Z`) : new Date();

    const productSales = await prisma.invoiceItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true, totalPrice: true },
      where: { invoice: { storeId: req.user!.storeId, createdAt: { gte: start, lte: end }, status: STATUS_COMPLETED } },
      orderBy: { _sum: { quantity: 'desc' } },
    });

    const productIds = productSales.map((p) => p.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, storeId: req.user!.storeId },
      select: { id: true, name: true, itemNumber: true, category: true, brand: true, sellingPrice: true, costPrice: true, stockQuantity: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    res.json(
      productSales.map((ps) => ({
        product: productMap.get(ps.productId) || null,
        totalQuantity: ps._sum.quantity || 0,
        totalRevenue: ps._sum.totalPrice || 0,
      }))
    );
  })
);
