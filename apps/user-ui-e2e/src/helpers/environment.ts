export const storefront = process.env.E2E_USER_UI_ORIGIN ?? 'http://localhost:3100';
export const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:8000';
if (new URL(storefront).port !== '3100') throw new Error('User UI E2E must use isolated port 3100');
