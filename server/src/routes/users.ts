import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { createUserSchema, updateUserSchema } from '../utils/schemas';
import { logAudit } from '../middleware/audit';

export const userRouter = Router();

userRouter.use(authenticate);
userRouter.use(authorize('admin'));

function safeUser(user: {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: string;
  isActive: boolean;
  createdAt: Date;
}) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

userRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const users = await prisma.user.findMany({
      where: { storeId: req.user!.storeId },
      select: { id: true, username: true, fullName: true, email: true, phone: true, role: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(users);
  })
);

userRouter.post(
  '/',
  validate(createUserSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const { username, password, fullName, email, phone, role } = req.body;

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) throw new ApiError(400, 'Username already exists.');

    if (email) {
      const dupEmail = await prisma.user.findUnique({ where: { email } });
      if (dupEmail) throw new ApiError(400, 'Email already in use.');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { storeId, username, password: hashedPassword, fullName, email: email || null, phone: phone ?? null, role },
    });

    await logAudit({ storeId, userId: req.user!.id, action: 'user.create', entityType: 'user', entityId: user.id, details: { username } });

    res.status(201).json(safeUser(user));
  })
);

userRouter.put(
  '/:id',
  validate(updateUserSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;
    const data = req.body;

    const existing = await prisma.user.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'User not found');

    const updateData: Record<string, unknown> = {};
    if (data.fullName !== undefined) updateData.fullName = data.fullName;
    if (data.email !== undefined) {
      if (data.email) {
        const dup = await prisma.user.findFirst({ where: { email: data.email, NOT: { id } } });
        if (dup) throw new ApiError(400, 'Email already in use.');
      }
      updateData.email = data.email || null;
    }
    if (data.phone !== undefined) updateData.phone = data.phone ?? null;
    if (data.role !== undefined) updateData.role = data.role;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    // Prevent the last active admin from being deactivated or demoted.
    if ((data.isActive === false || data.role === 'cashier') && existing.role === 'admin') {
      const adminCount = await prisma.user.count({ where: { storeId, role: 'admin', isActive: true } });
      const demotingSelf = id === req.user!.id;
      if (adminCount <= 1 || demotingSelf) {
        throw new ApiError(400, 'Cannot remove the last active admin account.');
      }
    }

    if (data.password) updateData.password = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.update({ where: { id }, data: updateData });

    await logAudit({ storeId, userId: req.user!.id, action: 'user.update', entityType: 'user', entityId: id, details: { username: user.username } });

    res.json(safeUser(user));
  })
);

userRouter.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const storeId = req.user!.storeId;

    if (id === req.user!.id) {
      throw new ApiError(400, 'You cannot delete your own account.');
    }

    const existing = await prisma.user.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'User not found');

    if (existing.role === 'admin') {
      const adminCount = await prisma.user.count({ where: { storeId, role: 'admin', isActive: true } });
      if (adminCount <= 1) {
        throw new ApiError(400, 'Cannot delete the last admin account.');
      }
    }

    await prisma.user.delete({ where: { id } });
    await logAudit({ storeId, userId: req.user!.id, action: 'user.delete', entityType: 'user', entityId: id, details: { username: existing.username } });

    res.json({ message: 'User deleted.' });
  })
);
