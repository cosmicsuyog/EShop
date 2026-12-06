import { test, expect } from '@playwright/test';
import { gateway, storefront } from './helpers/environment';
import { stubImageKitForScreenshots } from './helpers/screenshot-images';
import { resolve } from 'node:path';

test('isolated dev server: home, fixture product and real customer login', async ({ page, request }) => {
  test.setTimeout(180000);
  await stubImageKitForScreenshots(page);
  // Prove the screenshot helper works even when this fixture has no images.
  await page.goto('/');
  const imageWidth = await page.evaluate(async () => {
    const image = new Image();
    image.src = 'https://ik.imagekit.io/e2e-screenshot-stub-check.jpg';
    await image.decode();
    return image.naturalWidth;
  });
  expect(imageWidth).toBe(160);
  for (const path of ['/', '/product/e2e-test-product']) {
    const response = await page.goto(path);
    console.log(`GET ${storefront}${path} -> ${response?.status()}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    if (path.includes('/product/')) {
      await expect(page.locator('h1')).toContainText('E2E Test Product');
      await page.screenshot({ path: resolve(__dirname, '../../../test-output/isolated-smoke/product-images-stubbed.png') });
    }
  }
  await page.goto('/login?returnUrl=/cart');
  await page.getByLabel('Email address', { exact: true }).fill(process.env.E2E_CUSTOMER_EMAIL ?? 'e2e-customer-c@example.test');
  await page.getByLabel('Password', { exact: true }).fill(process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password');
  const login = page.waitForResponse(r => r.url() === gateway + '/api/login-user' && r.request().method() === 'POST');
  await page.locator('button[type=submit]').click();
  const response = await login;
  console.log(`POST /api/login-user from ${storefront} -> ${response.status()}`);
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/cart$/);
  const session = await page.evaluate(async url => {
    const result = await fetch(url + '/api/auth/logged-in-user', { credentials: 'include' });
    return { status: result.status, body: await result.json() };
  }, gateway);
  console.log(`Browser credentials GET /api/auth/logged-in-user -> ${session.status}`);
  expect(session.status).toBe(200);
  expect(session.body.user.email).toBe(process.env.E2E_CUSTOMER_EMAIL ?? 'e2e-customer-c@example.test');
  const refreshStatus = await page.evaluate(async url => (await fetch(url + '/api/auth/refresh-token', { method: 'POST', credentials: 'include' })).status, gateway);
  console.log(`Browser POST /api/auth/refresh-token from :3100 -> ${refreshStatus}`);
  expect(refreshStatus).toBe(200);
  const dev = await request.get(process.env.E2E_MAIN_UI_URL ?? 'http://localhost:3000', { timeout: 90000 });
  console.log(`Concurrent main dev server :3000 -> ${dev.status()}`);
  expect(dev.status()).toBe(200);
  expect((await request.get(storefront)).status()).toBe(200);
});
