import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const output = 'test-output/phase5a';
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const evidence = [];
for (const width of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 1000 }, isMobile: width === 390, hasTouch: width === 390 });
  await page.goto('http://localhost:3000/product/pepsi-coke', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.locator('.pdp-info h1').waitFor({ timeout: 60000 });
  await expect(page.getByRole('button', { name: 'Add to cart', exact: true })).toBeEnabled({ timeout: 60000 });
  await page.locator('.pdp-gallery img').first().evaluate(image => image.complete || new Promise(resolve => { image.onload = resolve; image.onerror = resolve; }));
  await page.screenshot({ path: `${output}/product-${width}.png`, fullPage: true });
  evidence.push(await page.evaluate(() => {
    const bounds = selector => {
      const element = document.querySelector(selector);
      const rect = element.getBoundingClientRect();
      return { x: rect.x, right: rect.right, width: rect.width, fontSize: getComputedStyle(element).fontSize };
    };
    return { viewport: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth, title: bounds('.pdp-info h1'), breadcrumb: bounds('.detail-breadcrumb'), gallery: bounds('.pdp-gallery'), description: bounds('#product-details-title'), reviews: bounds('.product-reviews-sidebar h2'), footer: bounds('.store-footer'), columns: getComputedStyle(document.querySelector('.pdp-grid')).gridTemplateColumns, stars: getComputedStyle(document.querySelector('.reviews-average .product-rating-stars')).color, quantityOptions: document.querySelectorAll('.pdp-quantity option').length, thumbnailRails: document.querySelectorAll('.pdp-gallery .product-image-thumbnails').length };
  }));
  if (width === 1440) {
    await page.locator('.image-zoom-frame').hover();
    evidence.at(-1).hoverZoom = await page.locator('.image-zoom-lens').isVisible();
    await page.screenshot({ path: `${output}/product-zoom.png` });
  }
  await page.close();
}
await fs.writeFile(`${output}/evidence.json`, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
await browser.close();
