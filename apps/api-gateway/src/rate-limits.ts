import type { Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import jwt from 'jsonwebtoken';

/** Use a verified stable identity, never a caller-supplied user ID or raw token. */
export function rateLimitIdentity(req: Request): string {
  const token = req.cookies?.accessToken ?? /^Bearer\s+(\S+)$/i.exec(req.header('authorization') ?? '')?.[1];
  if (typeof token === 'string') {
    try {
      const secret = process.env.ACCESS_TOKEN_SECRET;
      if (!secret) throw new Error('Access token secret is unavailable');
      const claims = jwt.verify(token, secret);
      if (typeof claims !== 'string' && typeof claims.id === 'string' &&
          claims.role === 'user' && claims.tokenUse === 'access' &&
          typeof claims.exp === 'number') return `user:${claims.id}`;
    } catch { /* Invalid credentials remain subject to an IP limit. */ }
  }
  return `ip:${ipKeyGenerator(req.ip ?? 'unknown')}`;
}

export function createWriteLimiter(windowMs: number, limit: number) {
  return rateLimit({
    windowMs, limit, keyGenerator: rateLimitIdentity,
    skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
    standardHeaders: true, legacyHeaders: false,
    handler: (req: Request & { rateLimit?: { resetTime?: Date } }, res: Response) => {
      const retryAfterSeconds = Math.max(1, Math.ceil(((req.rateLimit?.resetTime?.getTime() ?? Date.now() + windowMs) - Date.now()) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({ code: 'RATE_LIMITED', retryAfterSeconds });
    },
  });
}

export function globalWriteLimit() {
  const configured = Number(process.env.GLOBAL_RATE_LIMIT_MAX);
  return Number.isSafeInteger(configured) && configured > 0
    ? configured : process.env.NODE_ENV === 'production' ? 1000 : 10000;
}
