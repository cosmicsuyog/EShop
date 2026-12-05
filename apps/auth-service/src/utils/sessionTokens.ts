import jwt from 'jsonwebtoken';
export { verifyUserToken } from '@packages/libs/auth/verifyUserToken';
import {
  verifySellerToken,
  type SellerTokenUse as SharedSellerTokenUse,
} from '@packages/libs/auth/verifySellerToken';

export { verifySellerToken };

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

import type { UserTokenUse } from '@packages/libs/auth/verifyUserToken';
export type { UserTokenUse } from '@packages/libs/auth/verifyUserToken';

export type SellerTokenUse = SharedSellerTokenUse;

export const signUserToken = (
  userId: string,
  tokenUse: UserTokenUse,
  secret: string,
  jti: string,
  sessionVersion: number,
  rememberMe = true
) => {
  if (!secret) {
    throw new Error(
      `${
        tokenUse === 'access' ? 'ACCESS' : 'REFRESH'
      }_TOKEN_SECRET is not configured.`
    );
  }

  return jwt.sign(
    { id: userId, role: 'user', tokenUse, jti, sessionVersion, rememberMe },
    secret,
    {
    expiresIn:
      tokenUse === 'access'
        ? ACCESS_TOKEN_TTL_SECONDS
        : REFRESH_TOKEN_TTL_SECONDS,
    }
  );
};

export const signAdminToken = (
  userId: string,
  tokenUse: UserTokenUse,
  secret: string,
  jti: string,
  sessionVersion: number,
) => {
  if (!secret) throw new Error(`${tokenUse === 'access' ? 'ACCESS' : 'REFRESH'}_TOKEN_SECRET is not configured.`);
  return jwt.sign(
    { id: userId, role: 'admin', tokenUse, jti, sessionVersion, rememberMe: true },
    secret,
    { expiresIn: tokenUse === 'access' ? ACCESS_TOKEN_TTL_SECONDS : REFRESH_TOKEN_TTL_SECONDS },
  );
};
export const signSellerToken = (
  sellerId: string,
  tokenUse: SellerTokenUse,
  secret: string,
  jti: string
) => {
  if (!secret) {
    throw new Error(
      `${
        tokenUse === 'access' ? 'ACCESS' : 'REFRESH'
      }_TOKEN_SECRET is not configured.`
    );
  }

  return jwt.sign(
    { id: sellerId, role: 'seller', tokenUse, jti },
    secret,
    {
      expiresIn:
        tokenUse === 'access'
          ? ACCESS_TOKEN_TTL_SECONDS
          : REFRESH_TOKEN_TTL_SECONDS,
    }
  );
};
