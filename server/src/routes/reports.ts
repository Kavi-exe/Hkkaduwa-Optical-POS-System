import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';

export const reportRouter = Router();

reportRouter.use(authenticate);
reportRouter.use(authorize('admin'));

reportRouter.get('/daily', async (req: AuthRequest, res: Response) => {
  try {
    const { date } = req.query;
    const queryDate = date ? new Date(date as string) : new Date();
    const start = new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate());
    const end = new Date(start.getTime() + 86400000);

    const invoices = await prisma.invoice.findMany({
      where: { createdAt: { gte: start, lt: end }, status: 'completed' },
      include: { items: true, user: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const summary = {
      totalSales: invoices.length,
      totalRevenue: invoices.reduce((s, i) => s + i.grandTotal, 0),
      totalDiscount: invoices.reduce((s, i) => s + i.discount, 0),
      totalTax: invoices.reduce((s, i) => s + i.tax, 0),
      averageSale: invoices.length > 0 ? invoices.reduce((s, i) => s + i.grandTotal, 0) / invoices.length : 0,
    };

    res.json({ invoices, summary, date: start.toISOString().split('T')[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate daily report' });
  }
});

reportRouter.get('/monthly', async (req: AuthRequest, res: Response) => {
  try {
    const { year, month } = req.query;
    const now = new Date();
    const y = parseInt(year as string) || now.getFullYear();
    const m = parseInt(month as string) || now.getMonth() + 1;

    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0, 23, 59, 59, 999);

    const invoices = await prisma.invoice.findMany({
      where: { createdAt: { gte: start, lt: end }, status: 'completed' },
      include: { items: true, user: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const summary = {
      totalSales: invoices.length,
      totalRevenue: invoices.reduce((s, i) => s + i.grandTotal, 0),
      totalDiscount: invoices.reduce((s, i) => s + i.discount, 0),
      averageDailySale: invoices.length > 0 ? invoices.reduce((s, i) => s + i.grandTotal, 0) / new Date(y, m, 0).getDate() : 0,
    };

    res.json({ invoices, summary, month: `${y}-${m.toString().padStart(2, '0')}` });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate monthly report' });
  }
});

reportRouter.get('/inventory', async (_req: AuthRequest, res: Response) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: { stockQuantity: 'asc' },
    });

    const summary = {
      totalProducts: products.length,
      totalValue: products.reduce((s, p) => s + p.costPrice * p.stockQuantity, 0),
      lowStockCount: products.filter((p) => p.stockQuantity <= p.reorderLevel && p.stockQuantity > 0).length,
      outOfStockCount: products.filter((p) => p.stockQuantity === 0).length,
      availableCount: products.filter((p) => p.stockQuantity > p.reorderLevel).length,
    };

    res.json({ products, summary });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate inventory report' });
  }
});

reportRouter.get('/profit', async (req: AuthRequest, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate as string) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate ? new Date(endDate as string + 'T23:59:59.999Z') : new Date();

    const items = await prisma.invoiceItem.findMany({
      where: {
        invoice: { createdAt: { gte: start, lte: end }, status: 'completed' },
      },
      include: { product: { select: { costPrice: true, name: true } } },
    });

    let totalRevenue = 0;
    let totalCost = 0;
    let totalProfit = 0;

    const productProfits: Record<number, { name: string; revenue: number; cost: number; profit: number; quantity: number }> = {};

    for (const item of items) {
      const revenue = item.totalPrice;
      const cost = item.product.costPrice * item.quantity;
      const profit = revenue - cost;

      totalRevenue += revenue;
      totalCost += cost;
      totalProfit += profit;

      if (!productProfits[item.productId]) {
        productProfits[item.productId] = { name: item.product.name, revenue: 0, cost: 0, profit: 0, quantity: 0 };
      }
      productProfits[item.productId].revenue += revenue;
      productProfits[item.productId].cost += cost;
      productProfits[item.productId].profit += profit;
      productProfits[item.productId].quantity += item.quantity;
    }

    res.json({
      totalRevenue,
      totalCost,
      totalProfit,
      profitMargin: totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0,
      productProfits: Object.values(productProfits).sort((a, b) => b.profit - a.profit),
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate profit report' });
  }
});

reportRouter.get('/products', async (req: AuthRequest, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate as string) : new Date(0);
    const end = endDate ? new Date(endDate as string + 'T23:59:59.999Z') : new Date();

    const productSales = await prisma.invoiceItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true, totalPrice: true },
      where: { invoice: { createdAt: { gte: start, lte: end }, status: 'completed' } },
      orderBy: { _sum: { quantity: 'desc' } },
    });

    const productIds = productSales.map((p) => p.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, itemNumber: true, category: true, brand: true, sellingPrice: true, costPrice: true, stockQuantity: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    const result = productSales.map((ps) => ({
      product: productMap.get(ps.productId) || null,
      totalQuantity: ps._sum.quantity || 0,
      totalRevenue: ps._sum.totalPrice || 0,
    }));

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate product sales report' });
  }
});
