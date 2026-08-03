import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

const STATUS_COMPLETED = 'completed';

dashboardRouter.get(
  '/stats',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(todayStart.getTime() + 86400000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const invoiceWhere = { storeId, status: STATUS_COMPLETED };

    const [
      todaySales,
      monthlyRevenue,
      totalProducts,
      totalInvoices,
      lowStockCount,
    ] = await Promise.all([
      prisma.invoice.aggregate({
        where: { ...invoiceWhere, createdAt: { gte: todayStart, lt: todayEnd } },
        _sum: { grandTotal: true },
      }),
      prisma.invoice.aggregate({
        where: { ...invoiceWhere, createdAt: { gte: monthStart, lt: monthEnd } },
        _sum: { grandTotal: true },
      }),
      prisma.product.count({ where: { storeId } }),
      prisma.invoice.count({ where: invoiceWhere }),
      prisma.product.findMany({
        where: { storeId, status: { not: 'out_of_stock' } },
        select: { stockQuantity: true, reorderLevel: true },
      }).then((products) => products.filter((p) => p.stockQuantity <= p.reorderLevel).length),
    ]);

    const recentItems = await prisma.invoiceItem.findMany({
      where: { invoice: { storeId } },
      take: 50,
      orderBy: { createdAt: 'desc' },
      include: { product: { select: { name: true, image: true, sellingPrice: true, itemNumber: true } } },
      distinct: ['productId'],
    });

    res.json({
      todaySales: todaySales._sum.grandTotal || 0,
      monthlyRevenue: monthlyRevenue._sum.grandTotal || 0,
      totalProducts,
      totalInvoices,
      lowStockItems: lowStockCount,
      recentSales: recentItems.slice(0, 5).map((item) => ({
        id: item.productId,
        name: item.product.name,
        image: item.product.image,
        price: item.product.sellingPrice,
        itemNumber: item.product.itemNumber,
        quantity: item.quantity,
      })),
    });
  })
);

dashboardRouter.get(
  '/daily-sales',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const now = new Date();
    const days: { date: string; total: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const nextDate = new Date(date.getTime() + 86400000);

      const result = await prisma.invoice.aggregate({
        where: { storeId, status: STATUS_COMPLETED, createdAt: { gte: date, lt: nextDate } },
        _sum: { grandTotal: true },
      });

      days.push({ date: date.toISOString().split('T')[0], total: result._sum.grandTotal || 0 });
    }

    res.json(days);
  })
);

dashboardRouter.get(
  '/monthly-revenue',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const months: { month: string; total: number }[] = [];

    for (let i = 11; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
      const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);

      const result = await prisma.invoice.aggregate({
        where: { storeId, status: STATUS_COMPLETED, createdAt: { gte: monthStart, lt: monthEnd } },
        _sum: { grandTotal: true },
      });

      months.push({
        month: date.toLocaleString('default', { month: 'short', year: 'numeric' }),
        total: result._sum.grandTotal || 0,
      });
    }

    res.json(months);
  })
);

dashboardRouter.get(
  '/best-selling',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;

    const items = await prisma.invoiceItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true, totalPrice: true },
      where: { invoice: { storeId, status: STATUS_COMPLETED } },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 10,
    });

    const productIds = items.map((i) => i.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, storeId },
      select: { id: true, name: true, image: true, sellingPrice: true, itemNumber: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    res.json(items.map((item) => ({ ...item._sum, product: productMap.get(item.productId) || null })));
  })
);
