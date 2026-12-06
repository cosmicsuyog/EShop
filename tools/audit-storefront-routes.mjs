import { chromium } from 'playwright';
import { readdir, mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const output = resolve('test-output/pre-stage2');
const root = resolve('apps/user-ui/src/app');
const origin = 'http://localhost:3000';
const gateway = 'http://localhost:8000';
const catalog = await (await fetch(gateway + '/product/api/get-filtered-shops?limit=10')).json();
const shop = catalog.shops.find(shop => shop.name === 'E2E Seller A Shop');
const pages = (await readdir(root, { recursive: true })).filter(p => /(?:^|[\\/])page\.tsx$/.test(p));
const paths = pages.map(p => '/' + p.replace(/page\.tsx$/, '').replaceAll('\\', '/').replace(/\/$/, ''));
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of [1440,390]) for (const theme of ['light','dark']) {
    const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' });
    const guest = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' });
    const login = await ctx.request.post(gateway+'/api/login-user', { headers: {origin}, data: { email:process.env.E2E_CUSTOMER_EMAIL ?? 'e2e-customer-c@example.test', password:process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password' } });
    if (login.status() !== 200) throw Error('Fixture login '+login.status());
    const report=resolve(output,width+'-'+theme+'.json');
    const previous=await readFile(report,'utf8').then(JSON.parse).catch(()=>[]);
    const rows=[];
    for (const path of paths) {
      const existing=previous.find(row=>row.path===path);
      if (process.env.AUDIT_PATHS && !process.env.AUDIT_PATHS.split(',').includes(path) && existing && !existing.error) { rows.push(existing); continue; }
      const url = path.replace('[slug]',path.endsWith('/review')?'phase5b-test-drink':'pepsi-coke').replace('[id]',shop.id).replace('[orderId]','000000000000000000000000');
      const page = await (/^\/(login|register|forgot-password|seller\/)/.test(url)?guest:ctx).newPage();
      // This is a read-only visual audit, including the payment success screen.
      await page.route('**/*',r=>r.request().resourceType()==='xhr'||r.request().resourceType()==='fetch' ? (/^(GET|HEAD|OPTIONS)$/.test(r.request().method())?r.continue():r.abort()) : r.continue());
      const name = path.replace(/^\//,'').replaceAll('/','_').replace(/[\[\]]/g,'') || 'home';
      const row={path,name,width,theme};
      try {
        const response=await page.goto(origin+url,{waitUntil:'domcontentloaded',timeout:75000});
        row.status=response?.status();row.destination=page.url();
        if (!path.startsWith('/seller/')) {
          await page.locator('main').first().waitFor({timeout:15000});
          if (path.includes('[slug]') && !path.endsWith('/review')) await page.locator('.pdp-buy-column').waitFor();
          if (path==='/products') await page.locator('.product-card').first().waitFor();
          const ready = { '/profile':'.profile-shell', '/cart':'.cart-empty,.cart-table','/favorites':'.favorites-page','/account':'.account-dashboard,.account-profile-card' }[path];
          if (ready) await page.locator(ready).first().waitFor({timeout:25000});
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForTimeout(450);
        }
        if (path==='/') {
          await page.locator('.shell-footer').screenshot({path:resolve(output,width+'-'+theme+'-footer.png')});
          row.footerGap=await page.evaluate(()=>document.querySelector('.shell-legal').getBoundingClientRect().top-document.querySelector('.shell-wordmark').getBoundingClientRect().bottom);
          await page.evaluate(()=>window.scrollTo(0,0));
        }
        row.title=await page.locator('h1').first().textContent({timeout:2500}).catch(()=>null);
        row.overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      } catch(e){row.error=String(e).split('\n')[0];}
      await page.screenshot({path:resolve(output,width+'-'+theme+'-'+name+'.png'),timeout:10000, animations:'disabled'}).catch(e=>row.error=String(e).split('\n')[0]);
      rows.push(row);await page.close();
    }
    await writeFile(resolve(output,width+'-'+theme+'.json'),JSON.stringify(rows,null,2));await ctx.close();await guest.close();
  }
} finally {await browser.close();}
