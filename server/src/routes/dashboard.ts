import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get('/stats', async (_req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(todayStart.getTime() + 86400000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const [
      todaySales,
      monthlyRevenue,
      totalProducts,
      totalInvoices,
      lowStockItems,
    ] = await Promise.all([
      prisma.invoice.aggregate({
        where: { createdAt: { gte: todayStart, lt: todayEnd }, status: 'completed' },
        _sum: { grandTotal: true },
      }),
      prisma.invoice.aggregate({
        where: { createdAt: { gte: monthStart, lt: monthEnd }, status: 'completed' },
        _sum: { grandTotal: true },
      }),
      prisma.product.count(),
      prisma.invoice.count({ where: { status: 'completed' } }),
      prisma.product.findMany({
        where: { status: { not: 'out_of_stock' } },
        select: { stockQuantity: true, reorderLevel: true },
      }).then((products) => products.filter((p) => p.stockQuantity <= p.reorderLevel).length),
    ]);

    const recentlySold = await prisma.invoiceItem.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: { product: { select: { name: true, image: true, sellingPrice: true, itemNumber: true } } },
      distinct: ['productId'],
    });

    res.json({
      todaySales: todaySales._sum.grandTotal || 0,
      monthlyRevenue: monthlyRevenue._sum.grandTotal || 0,
      totalProducts,
      totalInvoices,
      lowStockItems,
      recentSales: recentlySold.slice(0, 5).map((item) => ({
        id: item.productId,
        name: item.product.name,
        image: item.product.image,
        price: item.product.sellingPrice,
        itemNumber: item.product.itemNumber,
        quantity: item.quantity,
      })),
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

dashboardRouter.get('/daily-sales', async (_req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const days: { date: string; total: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const nextDate = new Date(date.getTime() + 86400000);

      const result = await prisma.invoice.aggregate({
        where: {
          createdAt: { gte: date, lt: nextDate },
          status: 'completed',
        },
        _sum: { grandTotal: true },
      });

      days.push({
        date: date.toISOString().split('T')[0],
        total: result._sum.grandTotal || 0,
      });
    }

    res.json(days);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch daily sales' });
  }
});

dashboardRouter.get('/monthly-revenue', async (_req: AuthRequest, res: Response) => {
  try {
    const months: { month: string; total: number }[] = [];

    for (let i = 11; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
      const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);

      const result = await prisma.invoice.aggregate({
        where: { createdAt: { gte: monthStart, lt: monthEnd }, status: 'completed' },
        _sum: { grandTotal: true },
      });

      months.push({
        month: date.toLocaleString('default', { month: 'short', year: 'numeric' }),
        total: result._sum.grandTotal || 0,
      });
    }

    res.json(months);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch monthly revenue' });
  }
});

dashboardRouter.get('/best-selling', async (_req: AuthRequest, res: Response) => {
  try {
    const items = await prisma.invoiceItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true, totalPrice: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 10,
    });

    const productIds = items.map((i) => i.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, image: true, sellingPrice: true, itemNumber: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    const result = items.map((item) => ({
      ...item._sum,
      product: productMap.get(item.productId) || null,
    }));

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch best selling products' });
  }
});
