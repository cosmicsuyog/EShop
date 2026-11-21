import { stubImageKitForScreenshots } from './helpers/screenshot-images';
import { storefront } from './helpers/environment';
import { test, expect, request } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fixtures } from '../../../scripts/phase5b-fixtures.mjs';
import { PrismaClient } from '../../../generated/prisma';

test('real customer: cart badge, helpful, report, filters, pagination and review CRUD', async ({ page, context }) => {
  const data = await fixtures();
  const db = new PrismaClient();
  const product = await db.products.findUniqueOrThrow({ where: { id: data.productId, isTestData: true } });
  const path = `/product/api/products/${product.id}/reviews`;
  const payload = { rating: 5, title: 'Phase 5B1 customer review', body: 'A detailed customer experience for local browser verification.', displayName: 'Browser test customer', images: [] };
  const api = await request.newContext({ baseURL: 'http://localhost:8000', extraHTTPHeaders: { Origin: storefront } });
  const failures: string[] = [];
  page.on('response', response => { if (response.url().includes('/product/api/') && response.status() >= 400) failures.push(`${response.status()} ${response.request().method()} ${response.url()}`); });
  await mkdir('test-output/phase5b1', { recursive: true });
  try {
    // Only dedicated fixture users are seeded; existing customer reviews are preserved.
    for (const user of data.users.slice(0, 12)) {
      const seed = await request.newContext({ baseURL: 'http://localhost:8000', extraHTTPHeaders: { Origin: storefront } });
      expect((await seed.post('/api/login-user', { data: { email: user.email, password: data.password } })).status()).toBe(200);
      const own = (await (await seed.get(path)).json()).myReview;
      if (own) expect((await seed.delete(`/product/api/reviews/${own.id}`)).status()).toBe(200);
      const created = await seed.post(path, { data: payload }); expect(created.status(), await created.text()).toBe(201);
      await seed.dispose();
    }
    expect((await api.post('/api/login-user', { data: { email: data.users[13].email, password: data.password } })).status()).toBe(200);
    const own = (await (await api.get(path)).json()).myReview;
    if (own) await api.delete(`/product/api/reviews/${own.id}`);
    await api.delete('/api/cart');
    await context.addCookies((await api.storageState()).cookies);
    await page.goto(`${storefront}/product/${data.slug}`, { waitUntil: 'domcontentloaded' });
    const quantity = page.getByRole('combobox', { name: 'Quantity', exact: true });
    await quantity.selectOption('2');
    const added = page.waitForResponse(r => r.url().endsWith('/api/cart/items') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
    expect((await added).status()).toBe(200);
    await expect(page.getByRole('button', { name: /^Cart,/ })).toContainText('2');
    await expect(quantity.locator('option')).toHaveCount(Math.max(0, Math.min(product.stock, 10) - 2));
    await page.screenshot({ path: 'test-output/phase5b1/cart-added.png', fullPage: true });
    const reviews = page.locator('#reviews');
    await reviews.scrollIntoViewIfNeeded();
    const card = reviews.locator('.product-review-card').first();
    const helpful = card.getByRole('button', { name: 'Helpful', exact: true });
    for (const voted of [true, false]) {
      const pending = page.waitForResponse(r => r.url().endsWith('/helpful') && r.request().method() === 'POST');
      await helpful.click(); const response = await pending; expect(response.status()).toBe(200);
      const body = await response.json(); expect(body.voted).toBe(voted);
      await expect(helpful).toHaveAttribute('aria-pressed', String(voted));
      if (voted) await expect(card.locator('.review-helpful-count')).toContainText(String(body.helpfulCount));
      else await expect(card.locator('.review-helpful-count')).toHaveCount(0);
    }
    for (const status of [201, 409]) {
      page.once('dialog', dialog => dialog.accept('OTHER'));
      const pending = page.waitForResponse(r => r.url().endsWith('/report') && r.request().method() === 'POST');
      await card.getByRole('button', { name: 'Report', exact: true }).click(); expect((await pending).status()).toBe(status);
    }
    const sorted = page.waitForResponse(r => r.url().includes('/reviews?') && r.url().includes('sort=helpful'));
    await reviews.getByLabel('Sort by').selectOption('helpful'); expect((await sorted).status()).toBe(200);
    const five = reviews.getByRole('button', { name: /^Show 5 star reviews/ });
    for (const active of [true, false]) {
      const pending = page.waitForResponse(r => r.url().includes('/reviews?') && r.request().method() === 'GET');
      await five.click(); expect((await pending).status()).toBe(200); await expect(five).toHaveAttribute('aria-pressed', String(active));
    }
    const more = page.waitForResponse(r => r.url().includes('/reviews?') && r.url().includes('page=2'));
    await reviews.getByRole('button', { name: 'See more reviews' }).click(); expect((await more).status()).toBe(200);
    expect(await reviews.locator('.product-review-card').count()).toBeGreaterThan(10);
    await page.screenshot({ path: 'test-output/phase5b1/reviews-expanded.png', fullPage: true });
    await reviews.getByRole('link', { name: 'Write a product review' }).click();
    await expect(page).toHaveURL(url => url.pathname === `/product/${data.slug}/review`);
    await page.getByRole('radio').nth(4).click();
    await page.getByLabel('Write a review', { exact: true }).fill(payload.body);
    await page.getByLabel('Title your review').fill('Browser-created review');
    const created = page.waitForResponse(r => r.url().endsWith('/reviews') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Submit review', exact: true }).click(); expect((await created).status()).toBe(201);
    await expect(page).toHaveURL(/#reviews$/);
    await page.getByRole('link', { name: 'Edit your review' }).click();
    await page.getByLabel('Title your review').fill('Browser-edited review');
    const edited = page.waitForResponse(r => r.url().includes('/product/api/reviews/') && r.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Save review', exact: true }).click(); expect((await edited).status()).toBe(200);
    await expect(page).toHaveURL(/#reviews$/);
    await page.getByRole('link', { name: 'Edit your review' }).click();
    page.once('dialog', dialog => dialog.accept());
    const deleted = page.waitForResponse(r => r.url().includes('/product/api/reviews/') && r.request().method() === 'DELETE');
    await page.getByRole('button', { name: 'Delete review', exact: true }).click(); expect((await deleted).status()).toBe(200);
    await expect(page).toHaveURL(/#reviews$/);
    await page.screenshot({ path: 'test-output/phase5b1/review-deleted.png', fullPage: true });
    expect(failures).toHaveLength(1); expect(failures[0]).toContain('409 POST');
    console.log('Expected non-2xx:', failures);
  } finally { await db.$disconnect(); await api.dispose(); }
});

// Screenshots use local ImageKit stand-ins; API/auth remain real.
test.beforeEach(async ({ page }) => { await stubImageKitForScreenshots(page); });
