import type { NextFunction, Request, Response } from 'express';
import { AuthError } from '../error-handler/index.js';
import { verifyUserToken } from '../libs/auth/verifyUserToken.js';
import prisma from '../libs/prisma/index.js';
import redis from '../libs/redis/index.js';

export type AuthenticatedUser = { id: string; email: string; name: string };

declare module 'express-serve-static-core' {
  interface Request {
    authenticatedUser?: AuthenticatedUser;
  }
}

const getBearerToken = (authorization: string | undefined) =>
  authorization ? /^Bearer\s+(\S+)$/i.exec(authorization)?.[1] : undefined;

/** Verifies a customer access token and attaches the minimal safe profile to the request. */
export const requireAuthenticatedUser = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const token =
    typeof req.cookies?.accessToken === 'string'
      ? req.cookies.accessToken
      : getBearerToken(req.header('authorization'));

  if (!token) return next(new AuthError('Access token is required.'));

  try {
    const claims = verifyUserToken(token, process.env.ACCESS_TOKEN_SECRET, 'access');
    const activeUserId = await redis.get(`user_refresh_session:${claims.jti}`);
    if (activeUserId !== claims.id) {
      return next(new AuthError('Access token has been revoked.'));
    }

    const user = await prisma.users.findUnique({
      where: { id: claims.id },
      select: { id: true, email: true, name: true, sessionVersion: true },
    });
    if (!user || (user.sessionVersion ?? 0) !== claims.sessionVersion) {
      return next(new AuthError('Access token has been revoked.'));
    }

    req.authenticatedUser = { id: user.id, email: user.email, name: user.name };
    return next();
  } catch (error) {
    return next(error);
  }
};

/** Attaches a user when a valid session is present, while keeping public routes public. */
export const optionallyAuthenticatedUser = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const token = typeof req.cookies?.accessToken === 'string' ? req.cookies.accessToken : getBearerToken(req.header('authorization'));
  if (!token) return next();
  try {
    const claims = verifyUserToken(token, process.env.ACCESS_TOKEN_SECRET, 'access');
    const activeUserId = await redis.get(`user_refresh_session:${claims.jti}`);
    if (activeUserId !== claims.id) return next();
    const user = await prisma.users.findUnique({ where: { id: claims.id }, select: { id: true, email: true, name: true, sessionVersion: true } });
    if (user && (user.sessionVersion ?? 0) === claims.sessionVersion) req.authenticatedUser = { id: user.id, email: user.email, name: user.name };
  } catch { /* Public catalog requests should not fail because an optional cookie is stale. */ }
  return next();
};
