import { storefront } from './helpers/environment';
import { test, expect, request } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fixtures } from '../../../scripts/phase5b-fixtures.mjs';
import { PrismaClient } from '../../../generated/prisma';

test('real gateway review authorization, idempotency, reports and limiter scopes', async () => {
  execFileSync(process.execPath, ['scripts/verify-phase5b-reviews.mjs'], { cwd: process.cwd(), stdio: 'pipe' });
  execFileSync(process.execPath, ['scripts/verify-phase5b-limits.mjs'], { cwd: process.cwd(), stdio: 'pipe' });
});

test('real cart stock, quantity, own-product, availability and variant merge', async () => {
  const data = await fixtures();
  const db = new PrismaClient();
  const api = await request.newContext({ baseURL: 'http://localhost:8000', extraHTTPHeaders: { Origin: storefront } });
  const owner = await request.newContext({ baseURL: 'http://localhost:8000', extraHTTPHeaders: { Origin: storefront } });
  try {
    for (const [context, user] of [[api, data.users[13]], [owner, data.users[15]]] as const) {
      expect((await context.post('/api/login-user', { data: { email: user.email, password: data.password } })).status()).toBe(200);
    }
    await db.products.update({ where: { id: data.productId }, data: { stock: 10, status: 'Active', isDeleted: false } });
    expect((await api.delete('/api/cart')).status()).toBe(200);
    const add = (quantity: number, variantId: string | null = null) => api.post('/api/cart/items', { data: { productId: data.productId, quantity, variantId } });
    expect((await add(2)).status()).toBe(200);
    let response = await add(9);
    expect(response.status()).toBe(400); expect(await response.json()).toMatchObject({ code: 'EXCEEDS_STOCK', maxAllowed: 8 });
    expect((await add(1)).status()).toBe(200);
    expect((await add(2, 'large')).status()).toBe(200);
    expect((await add(1, 'large')).status()).toBe(200);
    let cart = (await (await api.get('/api/cart')).json()).cart;
    expect(cart.items).toHaveLength(2);
    expect(cart.items.map((line: { quantity: number }) => line.quantity)).toEqual([3, 3]);
    response = await api.patch(`/api/cart/items/${data.productId}`, { data: { variantId: 'large', quantity: 8 } });
    expect(response.status()).toBe(400); expect(await response.json()).toMatchObject({ code: 'EXCEEDS_STOCK', maxAllowed: 7 });
    expect((await api.patch(`/api/cart/items/${data.productId}`, { data: { variantId: 'large', quantity: 4 } })).status()).toBe(200);
    for (const quantity of [0, -1, 1.5, 11]) expect((await add(quantity)).status()).toBe(400);
    response = await owner.post('/api/cart/items', { data: { productId: data.productId, quantity: 1 } });
    expect(response.status()).toBe(403); expect((await response.json()).code).toBe('OWN_PRODUCT');
    await db.products.update({ where: { id: data.productId }, data: { stock: 0 } });
    response = await add(1); expect(response.status()).toBe(400); expect((await response.json()).code).toBe('OUT_OF_STOCK');
    for (const unavailable of [{ stock: 10, isDeleted: true }, { isDeleted: false, status: 'Pending' as const }]) {
      await db.products.update({ where: { id: data.productId }, data: unavailable });
      response = await add(1); expect(response.status()).toBe(404); expect((await response.json()).code).toBe('PRODUCT_UNAVAILABLE');
    }
    cart = (await (await api.get('/api/cart')).json()).cart;
    expect(cart.itemCount).toBe(7);
  } finally {
    await db.products.update({ where: { id: data.productId }, data: { stock: 10, status: 'Active', isDeleted: false } });
    await db.$disconnect(); await api.dispose(); await owner.dispose();
  }
});
