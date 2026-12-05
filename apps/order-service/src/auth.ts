import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '@packages/libs/prisma/index.js';
import redis from '@packages/libs/redis/index.js';
import { AuthError } from '@packages/error-handler/index.js';
import { verifyUserToken } from '@packages/libs/auth/verifyUserToken.js';
import { requireAuthenticatedSeller } from '@packages/middleware/seller-auth.middleware.js';
import { requireAuthenticatedAdmin } from '@packages/middleware/admin-auth.middleware.js';

export type CustomerRequest = Request & { customerId?: string };
export type OrderViewerRequest = CustomerRequest & { authenticatedSeller?: { id: string }; adminUser?: { id: string; role: 'admin' } };

export const requireCustomer = async (req: CustomerRequest, _res: Response, next: NextFunction) => {
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.header('authorization') ?? '')?.[1];
  const token = typeof req.cookies?.accessToken === 'string' ? req.cookies.accessToken : bearer;
  if (!token) return next(new AuthError('Sign in to place an order.'));
  try {
    const claims = verifyUserToken(token, process.env.ACCESS_TOKEN_SECRET, 'access');
    const [activeUserId, user] = await Promise.all([
      redis.get(`user_refresh_session:${claims.jti}`),
      prisma.users.findUnique({ where: { id: claims.id }, select: { id: true, sessionVersion: true } }),
    ]);
    if (!user || activeUserId !== user.id || user.sessionVersion !== claims.sessionVersion) {
      throw new AuthError('Your session has expired. Please sign in again.');
    }
    req.customerId = user.id;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const requireCustomerOrSeller = async (req: OrderViewerRequest, res: Response, next: NextFunction) => {
  const accessToken = typeof req.cookies?.accessToken === 'string' ? req.cookies.accessToken : undefined;
  if (accessToken && (jwt.decode(accessToken) as { role?: string } | null)?.role === 'admin') return requireAuthenticatedAdmin(req, res, next);
  if (typeof req.cookies?.['seller-access-token'] === 'string') {
    return requireAuthenticatedSeller(req, res, next);
  }
  return requireCustomer(req, res, next);
};
