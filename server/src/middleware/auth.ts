import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../utils/prisma';
import { env } from '../utils/env';
import { ApiError } from '../utils/errors';

export interface AuthUser {
  id: number;
  username: string;
  role: string;
  storeId: number;
  storeName: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

interface TokenPayload {
  id: number;
  username: string;
  role: string;
  storeId: number;
  storeName: string;
}

/** Verifies the JWT and loads the (active) store + user once per request so
 *  disabled stores/users are immediately locked out. */
export async function authenticate(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Access denied. No token provided.');
    }

    const token = authHeader.split(' ')[1];
    let payload: TokenPayload;
    try {
      payload = jwt.verify(token, env.jwtSecret) as TokenPayload;
    } catch {
      throw new ApiError(401, 'Invalid or expired token.');
    }

    const [user, store] = await Promise.all([
      prisma.user.findUnique({
        where: { id: payload.id },
        select: { id: true, username: true, role: true, isActive: true, storeId: true },
      }),
      prisma.store.findUnique({
        where: { id: payload.storeId },
        select: { id: true, name: true, isActive: true },
      }),
    ]);

    if (!user || !user.isActive) {
      throw new ApiError(401, 'Account is inactive or no longer exists.');
    }
    if (!store || !store.isActive) {
      throw new ApiError(403, 'This store account has been suspended. Contact support.');
    }
    if (user.storeId !== store.id) {
      throw new ApiError(401, 'Session is no longer valid.');
    }

    req.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      storeId: store.id,
      storeName: store.name,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function authorize(...roles: string[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new ApiError(401, 'Not authenticated.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'Access denied. Insufficient permissions.'));
    }
    next();
  };
}
