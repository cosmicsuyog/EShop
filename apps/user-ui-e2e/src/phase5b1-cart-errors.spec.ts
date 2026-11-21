import { storefront } from './helpers/environment';
import { test, expect, request } from '@playwright/test';
import { fixtures } from '../../../scripts/phase5b-fixtures.mjs';
import { PrismaClient } from '../../../generated/prisma';

test('real cart errors become toasts, rate limit and expired session redirect', async ({ page, context }) => {
  const data = await fixtures();
  const db = new PrismaClient();
  const api = await request.newContext({ baseURL: 'http://localhost:8000', extraHTTPHeaders: { Origin: storefront } });
  try {
    expect((await api.post('/api/login-user', { data: { email: data.users[15].email, password: data.password } })).status()).toBe(200);
    await context.addCookies((await api.storageState()).cookies);
    await page.goto(`${storefront}/product/${data.slug}`, { waitUntil: 'domcontentloaded' });
    let pending = page.waitForResponse(r => r.url().endsWith('/api/cart/items') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click(); expect((await pending).status()).toBe(403);
    await expect(page.getByText('You cannot add a product from your own shop', { exact: true })).toBeVisible();
    await context.clearCookies();
    expect((await api.post('/api/login-user', { data: { email: data.users[10].email, password: data.password } })).status()).toBe(200);
    await api.delete('/api/cart'); await context.addCookies((await api.storageState()).cookies);
    await page.goto(`${storefront}/product/${data.slug}`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('combobox', { name: 'Quantity', exact: true }).selectOption('2');
    for (const scenario of [
      { data: { stock: 1 }, status: 400, message: 'Only 1 more available' },
      { data: { stock: 0 }, status: 400, message: 'This product is out of stock' },
      { data: { stock: 10, isDeleted: true }, status: 404, message: 'This product is no longer available' },
    ]) {
      await db.products.update({ where: { id: data.productId }, data: scenario.data });
      pending = page.waitForResponse(r => r.url().endsWith('/api/cart/items') && r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Add to cart', exact: true }).click(); expect((await pending).status()).toBe(scenario.status);
      await expect(page.getByText(scenario.message, { exact: true })).toBeVisible();
    }
    await db.products.update({ where: { id: data.productId }, data: { stock: 10, isDeleted: false } });
    let limited = false;
    for (let index = 0; index < 61; index++) {
      if ((await api.post('/api/cart/items', { data: { productId: data.productId, quantity: 0 } })).status() === 429) { limited = true; break; }
    }
    expect(limited).toBe(true);
    pending = page.waitForResponse(r => r.url().endsWith('/api/cart/items') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click(); expect((await pending).status()).toBe(429);
    await expect(page.getByText(/You're doing that too fast. Try again in \d+ seconds/)).toBeVisible();
    await context.clearCookies();
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
    await expect(page).toHaveURL(new RegExp('/login\\?returnUrl='));
    expect(new URL(page.url()).searchParams.get('returnUrl')).toBe(`/product/${data.slug}`);
  } finally {
    await db.products.update({ where: { id: data.productId }, data: { stock: 10, isDeleted: false } });
    await db.$disconnect(); await api.dispose();
  }
});
