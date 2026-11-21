import { stubImageKitForScreenshots } from './helpers/screenshot-images';
import { storefront } from './helpers/environment';
/// <reference lib="dom" />
import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test.use({ baseURL: storefront });

const output = resolve(__dirname, '../../../test-output/stage1');
const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:8000';
const reference = pathToFileURL(resolve(__dirname, '../../../docs/design/eshop_improved.html')).href;

for (const width of [1440, 390]) {
  for (const theme of ['light', 'dark'] as const) {
    test(width + 'px ' + theme + ' shared shell', async ({ page }) => {
      await mkdir(output, { recursive: true });
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const capture = (name: string) => page.screenshot({ path: resolve(output, width + '-' + theme + '-' + name + '.png'), animations: 'disabled' });
      await page.goto(reference, { waitUntil: 'domcontentloaded' });
      await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
      await expect(page.locator('#ld')).toBeHidden({ timeout: 20000 });
      await capture('reference');
      await page.locator('footer').scrollIntoViewIfNeeded();
      await page.locator('footer').screenshot({ path: resolve(output, width + '-' + theme + '-reference-footer.png') });

      for (const [name, route] of [['home', '/'], ['pepsi', '/product/pepsi-coke'], ['login', '/login'], ['cart', '/cart']]) {
        if (name === 'cart') {
          const login = await page.request.post(gateway + '/api/login-user', {
            headers: { origin: storefront },
            data: { email: process.env.E2E_CUSTOMER_EMAIL ?? 'e2e-customer-c@example.test', password: process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password' },
          });
          expect(login.status()).toBe(200);
        }
        const response = await page.goto(route);
        expect(response?.status()).toBe(200);
        if (name === 'cart') await expect(page.locator('.cart-empty, .cart-table')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('.shell-nav')).toHaveCount(1);
        await expect(page.locator('.shell-footer')).toHaveCount(1);
        await expect(page.locator('.shell-burger')).toBeVisible({ visible: width < 900 });
        await expect(page.locator('.shell-nav')).toHaveAttribute('data-home', String(name === 'home'));
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (name === 'pepsi') await expect(page.locator('.pdp-buy-column')).toBeVisible();
        await capture(name);
        const columns = await page.locator('.shell-columns').boundingBox();
        const wordmark = await page.locator('.shell-wordmark').boundingBox();
        expect(wordmark!.y).toBeGreaterThanOrEqual(columns!.y + columns!.height);
        if (name === 'home') {
          await page.locator('.shell-footer').screenshot({ path: resolve(output, width + '-' + theme + '-footer.png') });
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.getByRole('button', { name: 'Search', exact: true }).click();
          await page.getByRole('searchbox').fill('Pepsi');
          await expect(page.locator('.shell-results').getByRole('link', { name: 'Pepsi' })).toBeVisible();
          await page.keyboard.press('Escape');
          if (width < 900) {
            await page.getByRole('button', { name: 'Menu', exact: true }).click();
            await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
            await page.keyboard.press('Escape');
          }
          const toggle = page.locator('.theme-toggle');
          await toggle.click();
          await page.reload();
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'light' ? 'dark' : 'light');
          await toggle.click();
        }
        if (name === 'pepsi') {
          await page.evaluate(() => window.scrollTo(0, 180));
          await expect(page.locator('.shell-nav')).toHaveAttribute('data-small', 'true');
          const geometry = await page.evaluate(() => {
            const nav = document.querySelector('.shell-nav')!;
            const buy = document.querySelector('.pdp-buy-column')!;
            return { navBottom: nav.getBoundingClientRect().bottom, navWidth: nav.getBoundingClientRect().width, buyTop: buy.getBoundingClientRect().top, position: getComputedStyle(buy).position };
          });
          await page.locator('#reviews').evaluate(el => el.scrollIntoView({ block: 'start' }));
          const reviews = await page.locator('#reviews').evaluate(el => ({ top: el.getBoundingClientRect().top, margin: getComputedStyle(el).scrollMarginTop }));
          console.log(width, theme, geometry, reviews);
          expect(reviews.top).toBeGreaterThanOrEqual(geometry.navBottom);
          if (width >= 1024) expect(geometry.buyTop).toBeGreaterThanOrEqual(geometry.navBottom);
        }
        if (name === 'cart') {
          await page.getByRole('button', { name: /^Cart,/ }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await expect(page.getByRole('button', { name: 'Checkout coming soon' })).toBeDisabled();
          await expect(page.getByRole('link', { name: 'View bag' })).toHaveAttribute('href', '/cart');
          await capture('drawer');
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
        }
      }
    });
  }
}

test('real fixture bag enforces its limit, updates the total and removes its line', async ({ page }) => {
  const login = await page.request.post(gateway + '/api/login-user', {
    headers: { origin: storefront },
    data: { email: process.env.E2E_CUSTOMER_EMAIL ?? 'e2e-customer-c@example.test', password: process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password' },
  });
  expect(login.status()).toBe(200);
  const detail = await page.request.get(gateway + '/product/api/products/e2e-test-product');
  const { product } = await detail.json();
  expect(product.isTestData).toBe(true);
  const path = gateway + '/api/cart/items';
  const headers = { origin: storefront };
  const initial = (await (await page.request.get(gateway + '/api/cart')).json()).cart;
  expect(initial.items.find((line: { productId: string }) => line.productId === product.id)).toBeUndefined();
  const limit = Math.min(10, product.stock);
  expect(limit).toBeGreaterThan(1);
  const added = await page.request.post(path, { headers, data: { productId: product.id, quantity: limit - 1 } });
  expect(added.ok()).toBe(true);
  try {
    await page.goto('/cart');
    await expect(page.locator('.cart-table')).toBeVisible();
    await page.getByRole('button', { name: /^Cart,/ }).click();
    const bag = page.getByRole('dialog');
    const line = bag.locator('.bag-line').filter({ hasText: product.title });
    await line.getByRole('button', { name: 'Increase quantity' }).click();
    await expect(line.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
    const total = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(initial.subtotal + limit * product.sale_price);
    await expect(bag.locator('.bag-bottom')).toContainText(total);
    await expect(page.getByText('Bag updated', { exact: true })).toBeVisible();
    await bag.screenshot({ path: resolve(output, 'populated-bag.png') });
    await line.getByRole('button', { name: 'Decrease quantity' }).click();
    await expect(line.getByRole('button', { name: 'Increase quantity' })).toBeEnabled();
    await line.getByRole('button', { name: 'Remove ' + product.title }).click();
    await expect(line).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cart, ' + initial.itemCount + ' items', includeHidden: true })).toHaveCount(1);
  } finally {
    const current = (await (await page.request.get(gateway + '/api/cart')).json()).cart;
    if (current.items.some((line: { productId: string }) => line.productId === product.id)) {
      expect((await page.request.delete(path + '/' + product.id, { headers })).ok()).toBe(true);
    }
  }
});

// Screenshots use local ImageKit stand-ins; API/auth remain real.
test.beforeEach(async ({ page }) => { await stubImageKitForScreenshots(page); });
