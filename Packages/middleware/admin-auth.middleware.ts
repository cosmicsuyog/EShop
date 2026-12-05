import type { NextFunction, Request, Response } from 'express';
import prisma from '@packages/libs/prisma/index.js';
import redis from '@packages/libs/redis/index.js';
import { AuthError, ForbiddenError } from '@packages/error-handler/index.js';
import { verifyAdminToken } from '@packages/libs/auth/verifyAdminToken.js';

declare module 'express-serve-static-core' {
  interface Request { adminUser?: { id: string; name: string; email: string; role: 'admin' }; role?: string; }
}

export const requireAuthenticatedAdmin = async (req: Request, _res: Response, next: NextFunction) => {
  const token = typeof req.cookies?.accessToken === 'string' ? req.cookies.accessToken :
    /^Bearer\s+(\S+)$/i.exec(req.header('authorization') ?? '')?.[1];
  if (!token) return next(new AuthError('Access token is required.'));
  try {
    const claims = verifyAdminToken(token, process.env.ACCESS_TOKEN_SECRET, 'access');
    const [session, user] = await Promise.all([
      redis.get(`admin_refresh_session:${claims.jti}`),
      prisma.users.findUnique({ where: { id: claims.id }, select: { id: true, name: true, email: true, role: true, sessionVersion: true } }),
    ]);
    if (session !== claims.id || !user || user.role !== 'admin' || user.sessionVersion !== claims.sessionVersion) {
      throw new AuthError('Admin session has expired.');
    }
    req.adminUser = { id: user.id, name: user.name, email: user.email, role: 'admin' };
    req.role = 'admin';
    return next();
  } catch (error) { return next(error); }
};

export const requireAdmin = (req: Request, _res: Response, next: NextFunction) =>
  req.role === 'admin' ? next() : next(new ForbiddenError('Access denied: admin only'));
