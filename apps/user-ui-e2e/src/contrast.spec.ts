import { storefront } from './helpers/environment';
/// <reference lib="dom" />
import { expect, test } from '@playwright/test';

// Resolve CSS colors through a canvas, including color-mix, then composite
// translucent ancestor surfaces before applying the WCAG relative luminance ratio.
function textContrast() {
  const ctx = document.createElement('canvas').getContext('2d')!;
  const rgba = (color: string) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  };
  const blend = (fg: number[], bg: number[]) => bg.map((v,i) => i < 3 ? v + (fg[i]-v)*fg[3]/255 : 255);
  const luminance = (rgb: number[]) => rgb.slice(0,3).reduce((sum,v,i) => {
    const c=v/255;
    return sum + [0.2126,0.7152,0.0722][i]*(c<=0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4);
  },0);
  const failures = new Set<string>();
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('main *, header *, footer *'))) {
    if (el.closest('[aria-hidden=true],:disabled,script,style') || !el.getClientRects().length ||
        !Array.from(el.childNodes).some(n=>n.nodeType===Node.TEXT_NODE && n.textContent?.trim())) continue;
    const style=getComputedStyle(el);
    if (style.visibility !== 'visible') continue;
    let surface=[255,255,255,255];
    const ancestors: HTMLElement[]=[];
    for (let p:HTMLElement|null=el;p;p=p.parentElement) ancestors.unshift(p);
    for (const a of ancestors) surface=blend(rgba(getComputedStyle(a).backgroundColor),surface);
    const a=luminance(surface), b=luminance(blend(rgba(style.color),surface));
    const ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
    const large=parseFloat(style.fontSize)>=(Number(style.fontWeight)>=700 ? 18.667 : 24);
    if (ratio < (large ? 3 : 4.5)) failures.add(el.tagName+'.'+el.className+' '+el.textContent?.trim().slice(0,28)+' '+ratio.toFixed(2));
  }
  return [...failures];
}

for (const theme of ['light','dark'] as const) {
  test('AA text contrast in the five storefront routes in '+theme, async ({ page }) => {
    test.setTimeout(240000);
    await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
    for (const path of ['/','/products','/product/pepsi-coke','/login','/cart']) {
      if (path==='/cart') {
        const login=await page.request.post('http://localhost:8000/api/login-user',{headers:{origin:storefront},data:{
          email:process.env.E2E_CUSTOMER_EMAIL ?? 'e2e-customer-c@example.test', password:process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password',
        }});
        expect(login.status()).toBe(200);
      }
      await page.goto(storefront+path,{waitUntil:'domcontentloaded'});
      await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
      if(path==='/products') await expect(page.locator('.product-card').first()).toBeVisible({timeout:45000});
      if(path.includes('pepsi')) await expect(page.locator('.pdp-buy-column')).toBeVisible({timeout:45000});
      if(path==='/cart') await expect(page.locator('.cart-empty,.cart-table')).toBeVisible({timeout:45000});
      expect.soft(await page.evaluate(textContrast),path+' '+theme).toEqual([]);
    }
  });
}
