import jwt, { JsonWebTokenError } from 'jsonwebtoken';
import { AuthError } from '../../error-handler/index.js';

export type AdminTokenUse = 'access' | 'refresh';
export type AdminTokenClaims = jwt.JwtPayload & {
  id: string;
  role: 'admin';
  tokenUse: AdminTokenUse;
  jti: string;
  sessionVersion: number;
};

export const verifyAdminToken = (token: string, secret: string | undefined, tokenUse: AdminTokenUse) => {
  if (!secret) throw new Error(`${tokenUse === 'access' ? 'ACCESS' : 'REFRESH'}_TOKEN_SECRET is not configured.`);
  let payload: string | jwt.JwtPayload;
  try { payload = jwt.verify(token, secret); }
  catch (error) {
    if (error instanceof JsonWebTokenError) throw new AuthError(`Invalid or expired ${tokenUse} token.`);
    throw error;
  }
  if (typeof payload === 'string' || payload.role !== 'admin' || payload.tokenUse !== tokenUse ||
      typeof payload.id !== 'string' || typeof payload.jti !== 'string' ||
      !Number.isInteger(payload.sessionVersion) || typeof payload.exp !== 'number' ||
      payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new AuthError(`Invalid ${tokenUse} token.`);
  }
  return payload as AdminTokenClaims;
};
