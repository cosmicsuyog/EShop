import jwt, { JsonWebTokenError } from 'jsonwebtoken';
import { AuthError } from '../../error-handler/index.js';

export type UserTokenUse = 'access' | 'refresh';

export type UserTokenClaims = jwt.JwtPayload & {
  id: string;
  role: 'user';
  tokenUse: UserTokenUse;
  jti: string;
  sessionVersion: number;
  rememberMe?: boolean;
};

export const verifyUserToken = (
  token: string,
  secret: string | undefined,
  tokenUse: UserTokenUse
): UserTokenClaims => {
  if (!secret) throw new Error(`${tokenUse === 'access' ? 'ACCESS' : 'REFRESH'}_TOKEN_SECRET is not configured.`);
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, secret);
  } catch (error) {
    if (error instanceof JsonWebTokenError) throw new AuthError(`Invalid or expired ${tokenUse} token.`);
    throw error;
  }
  if (
    typeof payload === 'string' || typeof payload.id !== 'string' || !payload.id ||
    payload.role !== 'user' || payload.tokenUse !== tokenUse ||
    typeof payload.jti !== 'string' || !payload.jti ||
    !Number.isInteger(payload.sessionVersion) || (payload.sessionVersion as number) < 0 ||
    (payload.rememberMe !== undefined && typeof payload.rememberMe !== 'boolean') ||
    typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)
  ) throw new AuthError(`Invalid ${tokenUse} token.`);
  return payload as UserTokenClaims;
};
