import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const backupRouter = Router();

backupRouter.use(authenticate);
backupRouter.use(authorize('admin'));

/** Full JSON export of a store's data for backup or migration. */
backupRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;

    const [
      store,
      users,
      products,
      customers,
      categories,
      invoices,
      inventoryTxns,
      revenueLogs,
    ] = await Promise.all([
      prisma.store.findUnique({ where: { id: storeId } }),
      prisma.user.findMany({
        where: { storeId },
        select: { id: true, username: true, fullName: true, email: true, phone: true, role: true, isActive: true, createdAt: true },
      }),
      prisma.product.findMany({ where: { storeId } }),
      prisma.customer.findMany({ where: { storeId } }),
      prisma.category.findMany({ where: { storeId } }),
      prisma.invoice.findMany({
        where: { storeId },
        include: { items: true },
      }),
      prisma.inventoryTransaction.findMany({ where: { storeId } }),
      prisma.revenueLog.findMany({ where: { storeId } }),
    ]);

    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      store,
      users,
      products,
      customers,
      categories,
      invoices,
      inventoryTxns,
      revenueLogs,
    };

    const filename = `pos-backup-${store?.slug ?? storeId}-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  })
);
