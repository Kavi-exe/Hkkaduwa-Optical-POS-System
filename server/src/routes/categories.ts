import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { createCategorySchema } from '../utils/schemas';
import { logAudit } from '../middleware/audit';

export const categoryRouter = Router();

categoryRouter.use(authenticate);

categoryRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const categories = await prisma.category.findMany({
      where: { storeId: req.user!.storeId },
      orderBy: { name: 'asc' },
    });
    res.json(categories);
  })
);

categoryRouter.post(
  '/',
  authorize('admin'),
  validate(createCategorySchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const { name, description } = req.body;

    const existing = await prisma.category.findUnique({
      where: { storeId_name: { storeId, name } },
    });
    if (existing) throw new ApiError(400, 'Category already exists.');

    const category = await prisma.category.create({ data: { storeId, name, description: description ?? null } });

    await logAudit({ storeId, userId: req.user!.id, action: 'category.create', entityType: 'category', entityId: category.id, details: { name } });

    res.status(201).json(category);
  })
);

categoryRouter.delete(
  '/:id',
  authorize('admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;

    const existing = await prisma.category.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'Category not found');

    await prisma.category.delete({ where: { id } });
    await logAudit({ storeId, userId: req.user!.id, action: 'category.delete', entityType: 'category', entityId: id, details: { name: existing.name } });

    res.json({ message: 'Category deleted.' });
  })
);
