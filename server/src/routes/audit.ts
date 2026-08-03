import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';
import { parsePagination, paginationMeta } from '../utils/pagination';

export const auditRouter = Router();

auditRouter.use(authenticate);
auditRouter.use(authorize('admin'));

auditRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { action, entityType } = req.query;
    const pagination = parsePagination(req.query as Record<string, unknown>);

    const where: Record<string, unknown> = { storeId: req.user!.storeId };
    if (action && typeof action === 'string') where.action = action;
    if (entityType && typeof entityType === 'string') where.entityType = entityType;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { fullName: true, username: true } } },
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ logs, pagination: paginationMeta(pagination, total) });
  })
);
