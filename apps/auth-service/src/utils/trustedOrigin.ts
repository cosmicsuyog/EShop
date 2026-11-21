import { developmentStorefrontOrigins } from '@packages/libs/auth/uiOrigins.js';

export const trustedUserInterfaceOrigin =
  process.env.USER_UI_ORIGIN ?? 'http://localhost:3000';

export const trustedSellerInterfaceOrigin =
  process.env.SELLER_UI_ORIGIN ?? 'http://localhost:3001';

export const trustedUserInterfaceOrigins = () => [trustedUserInterfaceOrigin, ...developmentStorefrontOrigins()];
export const isTrustedUserInterfaceOrigin = (origin?: string) => Boolean(origin && trustedUserInterfaceOrigins().includes(origin));
