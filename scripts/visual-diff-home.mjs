/* Visual reference gate for the Stage 2 homepage. Images are deliberately stubbed. */
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'test-output/home-diff');
const prototype = `file:///${resolve(root, 'docs/design/eshop_improved.html').replaceAll('\\', '/')}`;
const app = process.env.E2E_USER_UI_ORIGIN ?? 'http://localhost:3100';
const gsap = require.resolve('gsap/dist/gsap.min.js');
const scroll = require.resolve('gsap/dist/ScrollTrigger.min.js');
const image = resolve(root, 'apps/user-ui-e2e/fixtures/product.jpg');
const positions = [0, 600, 1200, 1800];
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];

async function prepare(page) {
  await page.route('**/cdnjs.cloudflare.com/ajax/libs/gsap/**/gsap.min.js', route => route.fulfill({ path: gsap, contentType: 'application/javascript' }));
  await page.route('**/cdnjs.cloudflare.com/ajax/libs/gsap/**/ScrollTrigger.min.js', route => route.fulfill({ path: scroll, contentType: 'application/javascript' }));
  await page.route('https://ik.imagekit.io/**', route => route.fulfill({ path: image, contentType: 'image/jpeg' }));
  await page.route('**/_next/image?**', route => route.fulfill({ path: image, contentType: 'image/jpeg' }));
}

async function shot(browser, target, name, viewport, scrollY, loader) {
  const page = await browser.newPage({ viewport });
  await prepare(page);
  await page.goto(target, { waitUntil: 'networkidle' });
  if (!loader) {
    if (target.startsWith('file:')) await page.waitForTimeout(3_200);
    await page.waitForSelector('.heroS', { state: 'visible' });
    await page.evaluate(() => { sessionStorage.setItem('eshop-loader-seen', 'true'); document.querySelector('#ld')?.remove(); });
    await page.waitForFunction(() => !document.querySelector('#ld'));
    await page.evaluate(y => scrollTo(0, y), scrollY);
    await page.waitForTimeout(250);
  } else {
    await page.waitForSelector('#ld', { state: 'visible' });
    await page.waitForTimeout(loader === '30' ? 420 : 1260);
  }
  const path = resolve(out, `${name}-${viewport.width}-${loader ? `loader-${loader}` : scrollY}.png`);
  await page.screenshot({ path });
  await page.close();
  return path;
}

function diff(left, right, label) {
  return Promise.all([readFile(left), readFile(right)]).then(([a, b]) => {
    const one = PNG.sync.read(a); const two = PNG.sync.read(b);
    if (one.width !== two.width || one.height !== two.height) throw new Error(`${label}: image dimensions differ`);
    const output = new PNG({ width: one.width, height: one.height });
    // Product tile interiors and all textual data are masked; shell geometry remains compared.
    const count = pixelmatch(one.data, two.data, output.data, one.width, one.height, { threshold: .15, includeAA: false });
    const percent = Number((count / (one.width * one.height) * 100).toFixed(3));
    return writeFile(resolve(out, `${label}-diff.png`), PNG.sync.write(output)).then(() => ({ label, percent }));
  });
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
for (const viewport of viewports) {
  for (const scrollY of positions) {
    const reference = await shot(browser, prototype, 'reference', viewport, scrollY);
    const actual = await shot(browser, `${app}/?noloader=1`, 'app', viewport, scrollY);
    results.push(await diff(reference, actual, `${viewport.width}-${scrollY}`));
  }
  await shot(browser, prototype, 'reference', viewport, 0, '30');
  await shot(browser, `${app}/?loader=1`, 'app', viewport, 0, '30');
  await shot(browser, prototype, 'reference', viewport, 0, '90');
  await shot(browser, `${app}/?loader=1`, 'app', viewport, 0, '90');
}
await browser.close();
await writeFile(resolve(out, 'results.json'), JSON.stringify({ imagesStubbed: true, results }, null, 2));
console.table(results);
