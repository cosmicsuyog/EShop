import type { Response } from 'express';
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS } from '../sessionTokens';

const DEFAULT_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export const sessionCookieOptions = () => {
  const localHttp = process.env.NODE_ENV !== 'production' && process.env.LOCAL_HTTP_COOKIES === 'true';
  return { httpOnly: true, secure: !localHttp, sameSite: localHttp ? 'lax' as const : 'none' as const, path: '/' };
};

export const setCookie = (
  res: Response,
  name: string,
  value: string,
  maxAge: number | null = DEFAULT_COOKIE_MAX_AGE
) => {
  res.cookie(name, value, {
    ...sessionCookieOptions(),
    ...(maxAge === null ? {} : { maxAge }),
  });
};

// A session cookie has no browser persistence; token expiry still applies.
export const setUserSessionCookies = (
  res: Response,
  accessToken: string,
  refreshToken: string,
  rememberMe: boolean
) => {
  setCookie(res, 'accessToken', accessToken, rememberMe ? ACCESS_TOKEN_TTL_SECONDS * 1000 : null);
  setCookie(res, 'refreshToken', refreshToken, rememberMe ? REFRESH_TOKEN_TTL_SECONDS * 1000 : null);
};
