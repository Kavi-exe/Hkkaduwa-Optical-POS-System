import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { updateSettingsSchema } from '../utils/schemas';
import { logAudit } from '../middleware/audit';

export const settingsRouter = Router();

settingsRouter.use(authenticate);

function publicSettings(store: {
  id: number;
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxEnabled: boolean;
  taxRate: number;
  currency: string;
  receiptFooter: string | null;
  plan: string;
  createdAt: Date;
}) {
  return {
    id: store.id,
    name: store.name,
    slug: store.slug,
    address: store.address,
    phone: store.phone,
    email: store.email,
    taxEnabled: store.taxEnabled,
    taxRate: store.taxRate,
    currency: store.currency,
    receiptFooter: store.receiptFooter,
    plan: store.plan,
    createdAt: store.createdAt,
  };
}

settingsRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const store = await prisma.store.findUnique({ where: { id: req.user!.storeId } });
    if (!store) throw new ApiError(404, 'Store not found');
    res.json(publicSettings(store));
  })
);

settingsRouter.put(
  '/',
  authorize('admin'),
  validate(updateSettingsSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const data = req.body;

    const store = await prisma.store.update({
      where: { id: storeId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.address !== undefined && { address: data.address ?? null }),
        ...(data.phone !== undefined && { phone: data.phone ?? null }),
        ...(data.email !== undefined && { email: data.email ?? null }),
        ...(data.taxEnabled !== undefined && { taxEnabled: data.taxEnabled }),
        ...(data.taxRate !== undefined && { taxRate: data.taxRate }),
        ...(data.currency !== undefined && { currency: data.currency }),
        ...(data.receiptFooter !== undefined && { receiptFooter: data.receiptFooter ?? null }),
      },
    });

    await logAudit({ storeId, userId: req.user!.id, action: 'settings.update', entityType: 'store', entityId: storeId, details: { fields: Object.keys(data) } });

    res.json(publicSettings(store));
  })
);

/** Permanently delete a store's sales history: invoices (cascading their
 *  items), revenue logs and sale/refund inventory transactions, then reset
 *  the daily invoice counters so numbering restarts at 0001.
 *  Stock quantities are intentionally left untouched — treat this as a
 *  clean start / stock take. Prescriptions, customers and products are kept. */
async function resetSalesData(storeId: number) {
  return prisma.$transaction(async (tx) => {
    const deleted = {
      invoices: await tx.invoice.count({ where: { storeId } }),
      items: await tx.invoiceItem.count({ where: { invoice: { storeId } } }),
      revenueLogs: await tx.revenueLog.count({ where: { storeId } }),
      inventoryTransactions: await tx.inventoryTransaction.count({
        where: { storeId, type: { in: ['sale', 'refund'] } },
      }),
    };

    await tx.inventoryTransaction.deleteMany({ where: { storeId, type: { in: ['sale', 'refund'] } } });
    await tx.revenueLog.deleteMany({ where: { storeId } });
    await tx.invoice.deleteMany({ where: { storeId } });
    await tx.sequence.deleteMany({ where: { storeId, name: { startsWith: 'INV-' } } });

    return deleted;
  });
}

settingsRouter.post(
  '/reset-dashboard',
  authorize('admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const deleted = await resetSalesData(storeId);
    await logAudit({ storeId, userId: req.user!.id, action: 'dashboard.reset', entityType: 'store', entityId: storeId, details: deleted });
    res.json({ message: 'Dashboard reset. All sales analytics cleared.', deleted });
  })
);

settingsRouter.post(
  '/reset-invoices',
  authorize('admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const deleted = await resetSalesData(storeId);
    await logAudit({ storeId, userId: req.user!.id, action: 'invoice.history.reset', entityType: 'store', entityId: storeId, details: deleted });
    res.json({ message: 'Invoice history reset.', deleted });
  })
);
