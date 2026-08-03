import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { createHoldingSchema } from '../utils/schemas';
import { generateHoldingNumber } from '../utils/invoiceNumber';
import { logAudit } from '../middleware/audit';

export const holdingRouter = Router();

holdingRouter.use(authenticate);

holdingRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const holdings = await prisma.holdingSale.findMany({
      where: { storeId: req.user!.storeId },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { fullName: true } } },
    });
    res.json(holdings);
  })
);

holdingRouter.post(
  '/',
  validate(createHoldingSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const { items, subtotal, discount, tax, grandTotal, customerName } = req.body;

    const invoiceNumber = await prisma.$transaction(async (tx) => generateHoldingNumber(tx, storeId));

    const holding = await prisma.holdingSale.create({
      data: {
        storeId,
        userId: req.user!.id,
        invoiceNumber,
        customerName: customerName ?? null,
        items: JSON.stringify(items),
        subtotal,
        discount,
        tax,
        grandTotal,
      },
    });

    await logAudit({ storeId, userId: req.user!.id, action: 'holding.create', entityType: 'holding', entityId: holding.id, details: { invoiceNumber } });

    res.status(201).json(holding);
  })
);

holdingRouter.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;

    const existing = await prisma.holdingSale.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'Holding sale not found');

    await prisma.holdingSale.delete({ where: { id } });
    res.json({ message: 'Holding sale removed.' });
  })
);
