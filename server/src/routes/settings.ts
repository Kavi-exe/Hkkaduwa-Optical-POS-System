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
