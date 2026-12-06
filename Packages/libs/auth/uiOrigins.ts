/** Extra storefront origin is opt-in and ignored in production. */
export const developmentStorefrontOrigins = (): string[] => {
  if (process.env.NODE_ENV === 'production' || !process.env.E2E_USER_UI_ORIGIN) return [];
  const url = new URL(process.env.E2E_USER_UI_ORIGIN);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('E2E_USER_UI_ORIGIN must be a loopback origin');
  return [url.origin];
};
