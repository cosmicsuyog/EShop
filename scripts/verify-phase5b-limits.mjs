import { request, expect } from '@playwright/test';
import { fixtures } from './phase5b-fixtures.mjs';

const data = await fixtures();
const api = await request.newContext({ baseURL: 'http://localhost:8000', extraHTTPHeaders: { Origin: 'http://localhost:3000' } });
try {
  const login = await api.post('/api/login-user', { data: { email: data.users[14].email, password: data.password } });
  expect(login.status(), await login.text()).toBe(200);
  const path = `/product/api/products/${data.productId}/reviews`;
  // Invalid input exercises the limiter without creating customer content.
  for (let index = 0; index < 5; index++) {
    const response = await api.post(path, { data: {} });
    expect(response.status()).toBe(400);
  }
  const limited = await api.post(path, { data: {} });
  expect(limited.status()).toBe(429);
  expect((await limited.json()).code).toBe('RATE_LIMITED');
  expect(Number(limited.headers()['retry-after'])).toBeGreaterThan(0);
  const images = await api.post('/product/api/reviews/images', { data: {} });
  expect(images.status()).toBe(429);
  expect((await api.get(path)).status()).toBe(200);
  const cleared = await api.delete('/api/cart');
  expect(cleared.status()).toBe(200);
  const cart = await api.post('/api/cart/items', { data: { productId: data.productId, quantity: 2 } });
  expect(cart.status(), await cart.text()).toBe(200);
  expect((await cart.json()).cart.itemCount).toBe(2);
  console.log('Real gateway: review POST 429, image POST 429, review GET 200, cart add 200 with quantity 2; Retry-After present.');
} finally {
  await api.dispose();
}
