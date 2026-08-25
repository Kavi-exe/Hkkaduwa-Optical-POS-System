import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../utils/prisma';
import { env } from '../utils/env';
import { authenticate, AuthRequest } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { changePasswordSchema, loginSchema, registerSchema } from '../utils/schemas';
import { slugify } from '../utils/slug';
import { logAudit } from '../middleware/audit';

export const authRouter = Router();

function signToken(user: { id: number; username: string; role: string; storeId: number; storeName: string }) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, storeId: user.storeId, storeName: user.storeName },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as any }
  );
}

function publicUser(user: { id: number; username: string; fullName: string; email: string | null; phone: string | null; role: string }) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
}

/** Self-serve onboarding: creates a new store + its admin user. */
authRouter.post(
  '/register',
  authRateLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res: Response) => {
    const { storeName, fullName, username, password, email } = req.body;

    const existingUser = await prisma.user.findUnique({ where: { username } });
    if (existingUser) {
      throw new ApiError(409, 'That username is already taken.');
    }

    const baseSlug = slugify(storeName);
    let slug = baseSlug;
    let suffix = 1;
    while (await prisma.store.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const store = await prisma.$transaction(async (tx) => {
      const createdStore = await tx.store.create({
        data: {
          name: storeName,
          slug,
          currency: 'Rs',
          taxEnabled: false,
          taxRate: 0,
          plan: 'starter',
        },
      });

      await tx.user.create({
        data: {
          storeId: createdStore.id,
          username,
          password: hashedPassword,
          fullName,
          email: email || null,
          role: 'admin',
        },
      });

      return createdStore;
    });

    await logAudit({
      storeId: store.id,
      action: 'store.register',
      entityType: 'store',
      entityId: store.id,
      details: { storeName, username },
    });

    const user = await prisma.user.findUnique({
      where: { username },
      select: { id: true, username: true, fullName: true, email: true, phone: true, role: true, storeId: true },
    });

    if (!user) throw new ApiError(500, 'Account creation failed');

    const token = signToken({ id: user.id, username: user.username, role: user.role, storeId: user.storeId, storeName: store.name });

    res.status(201).json({
      token,
      user: publicUser(user),
      store: { id: store.id, name: store.name, slug: store.slug, currency: store.currency },
    });
  })
);

authRouter.post(
  '/login',
  authRateLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res: Response) => {
    const { username, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { username },
      include: { store: { select: { id: true, name: true, slug: true, currency: true, isActive: true } } },
    });

    if (!user || !user.isActive) {
      throw new ApiError(401, 'Invalid username or password.');
    }
    if (!user.store.isActive) {
      throw new ApiError(403, 'This store account is suspended. Contact support.');
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      throw new ApiError(401, 'Invalid username or password.');
    }

    const token = signToken({ id: user.id, username: user.username, role: user.role, storeId: user.storeId, storeName: user.store.name });

    res.json({
      token,
      user: publicUser(user),
      store: { id: user.store.id, name: user.store.name, slug: user.store.slug, currency: user.store.currency },
    });
  })
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        store: { select: { id: true, name: true, slug: true, currency: true, taxEnabled: true, taxRate: true, plan: true, isActive: true } },
      },
    });

    if (!user) throw new ApiError(404, 'User not found');

    res.json({ user: publicUser(user), store: user.store });
  })
);

authRouter.put(
  '/password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw new ApiError(404, 'User not found');

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) throw new ApiError(400, 'Current password is incorrect.');

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { password: hashedPassword } });

    await logAudit({ storeId: req.user!.storeId, userId: user.id, action: 'auth.password_change', entityType: 'user', entityId: user.id });

    res.json({ message: 'Password updated successfully.' });
  })
);
