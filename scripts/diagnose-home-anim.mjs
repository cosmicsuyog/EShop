import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'test-output/home-anim');
const app = process.env.E2E_USER_UI_ORIGIN ?? 'http://localhost:3100';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const messages = [];
page.on('console', entry => messages.push({ type: entry.type(), text: entry.text() }));
page.on('pageerror', error => messages.push({ type: 'pageerror', text: error.message }));
await mkdir(out, { recursive: true });
await page.goto(`${app}/?loader=1&motion=force`, { waitUntil: 'domcontentloaded' });
const frames = [];
for (let milliseconds = 0; milliseconds <= 4000; milliseconds += 150) {
  await page.waitForTimeout(milliseconds === 0 ? 0 : 150);
  const state = await page.evaluate(() => {
    const loader = document.querySelector<HTMLElement>('#ld');
    const top = document.querySelector<HTMLElement>('#ld i:first-child');
    const bottom = document.querySelector<HTMLElement>('#ld i:nth-child(2)');
    const word = document.querySelector<HTMLElement>('#hl .i');
    return {
      loader: loader ? getComputedStyle(loader).display : 'removed',
      counter: document.querySelector('#ldn')?.textContent ?? 'removed',
      topTransform: top ? getComputedStyle(top).transform : 'removed',
      bottomTransform: bottom ? getComputedStyle(bottom).transform : 'removed',
      wordTransform: word ? getComputedStyle(word).transform : 'missing',
      wordOpacity: word ? getComputedStyle(word).opacity : 'missing',
      session: sessionStorage.getItem('eshop-loader-seen'),
      triggerCount: window.__homeAnimationState?.triggerCount ?? null,
    };
  });
  const imagePath = resolve(out, `loader-${String(milliseconds).padStart(4, '0')}.png`);
  await page.screenshot({ path: imagePath });
  frames.push({ milliseconds, ...state, imagePath });
}
await page.goto(`${app}/?motion=force`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1_000);
const secondNavigation = await page.evaluate(() => ({ loader: Boolean(document.querySelector('#ld')), session: sessionStorage.getItem('eshop-loader-seen') }));
await page.goto(`${app}/?loader=1&motion=force`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(50);
const forced = await page.evaluate(() => ({ loader: Boolean(document.querySelector('#ld')), counter: document.querySelector('#ldn')?.textContent ?? 'removed' }));
await writeFile(resolve(out, 'loader-diagnosis.json'), JSON.stringify({ frames, secondNavigation, forced, messages }, null, 2));
console.table(frames.map(({ milliseconds, counter, loader, topTransform, wordTransform, session }) => ({ milliseconds, counter, loader, topTransform, wordTransform, session })));
console.log({ secondNavigation, forced, messages });
await browser.close();
