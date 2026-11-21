import type { Response } from 'express';

const DEFAULT_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export const sessionCookieOptions = () => {
  const localHttp = process.env.NODE_ENV !== 'production' && process.env.LOCAL_HTTP_COOKIES === 'true';
  return { httpOnly: true, secure: !localHttp, sameSite: localHttp ? 'lax' as const : 'none' as const, path: '/' };
};

export const setCookie = (
  res: Response,
  name: string,
  value: string,
  maxAge = DEFAULT_COOKIE_MAX_AGE
) => {
  res.cookie(name, value, {
    ...sessionCookieOptions(),
    maxAge,
  });
};
