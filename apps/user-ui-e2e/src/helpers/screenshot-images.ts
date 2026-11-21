import type { Page } from '@playwright/test';
import { resolve } from 'node:path';

/** Screenshot-only stand-in. Never use in image delivery/network tests. */
export async function stubImageKitForScreenshots(page: Page) {
  console.log('Screenshot images were stubbed: ImageKit requests use a local test image.');
  const path = resolve(__dirname, '../../fixtures/product.jpg');
  await page.route('https://ik.imagekit.io/**', route => route.fulfill({ status: 200, contentType: 'image/jpeg', path }));
  // Next's image optimizer fetches upstream server-side, outside page.route.
  await page.route('**/_next/image?**', async route => {
    const source = new URL(route.request().url()).searchParams.get('url');
    if (source && new URL(source, 'http://localhost').hostname === 'ik.imagekit.io') {
      await route.fulfill({ status: 200, contentType: 'image/jpeg', path });
    } else await route.continue();
  });
}
