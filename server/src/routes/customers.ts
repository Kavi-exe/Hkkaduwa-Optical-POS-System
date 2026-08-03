import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { parsePagination, paginationMeta } from '../utils/pagination';
import { createCustomerSchema, updateCustomerSchema } from '../utils/schemas';
import { logAudit } from '../middleware/audit';

export const customerRouter = Router();

customerRouter.use(authenticate);

customerRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { search } = req.query;
    const pagination = parsePagination(req.query as Record<string, unknown>);

    const where: Record<string, unknown> = { storeId: req.user!.storeId };
    if (search && typeof search === 'string') {
      where.OR = [{ name: { contains: search } }, { phone: { contains: search } }];
    }

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { updatedAt: 'desc' },
        include: { _count: { select: { invoices: true } } },
      }),
      prisma.customer.count({ where }),
    ]);

    res.json({ customers, pagination: paginationMeta(pagination, total) });
  })
);

customerRouter.get(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const customer = await prisma.customer.findFirst({
      where: { id, storeId: req.user!.storeId },
      include: {
        invoices: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: { items: true },
        },
      },
    });
    if (!customer) throw new ApiError(404, 'Customer not found');
    res.json(customer);
  })
);

customerRouter.post(
  '/',
  validate(createCustomerSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = req.body;
    const customer = await prisma.customer.create({
      data: {
        storeId: req.user!.storeId,
        name: data.name,
        phone: data.phone ?? null,
        address: data.address ?? null,
        email: data.email || null,
      },
    });

    await logAudit({ storeId: req.user!.storeId, userId: req.user!.id, action: 'customer.create', entityType: 'customer', entityId: customer.id, details: { name: customer.name } });

    res.status(201).json(customer);
  })
);

customerRouter.put(
  '/:id',
  validate(updateCustomerSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;
    const data = req.body;

    const existing = await prisma.customer.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'Customer not found');

    const customer = await prisma.customer.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.phone !== undefined && { phone: data.phone ?? null }),
        ...(data.address !== undefined && { address: data.address ?? null }),
        ...(data.email !== undefined && { email: data.email || null }),
      },
    });

    await logAudit({ storeId, userId: req.user!.id, action: 'customer.update', entityType: 'customer', entityId: id, details: { name: customer.name } });

    res.json(customer);
  })
);

customerRouter.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;

    const existing = await prisma.customer.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'Customer not found');

    const invoiceCount = await prisma.invoice.count({ where: { customerId: id } });
    if (invoiceCount > 0) {
      throw new ApiError(400, 'Cannot delete a customer with invoice history.');
    }

    await prisma.customer.delete({ where: { id } });
    await logAudit({ storeId, userId: req.user!.id, action: 'customer.delete', entityType: 'customer', entityId: id, details: { name: existing.name } });

    res.json({ message: 'Customer deleted.' });
  })
);
