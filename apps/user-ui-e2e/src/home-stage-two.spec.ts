import { expect, test } from './helpers/console-errors';

test.describe('Stage 2 homepage', () => {
  test('loads without hydration warnings, horizontal overflow, or layout shift', async ({ page }) => {
    await page.addInitScript(() => {
      const testWindow = window as Window & typeof globalThis & { __layoutShift?: number; __layoutShiftSources?: string[] };
      testWindow.__layoutShift = 0;
      testWindow.__layoutShiftSources = [];
      new PerformanceObserver(entries => {
        for (const entry of entries.getEntries() as PerformanceEntryList & Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
          if (!entry.hadRecentInput) {
            testWindow.__layoutShift = (testWindow.__layoutShift ?? 0) + (entry.value ?? 0);
            testWindow.__layoutShiftSources?.push(`${entry.startTime.toFixed(0)}:${((entry as PerformanceEntry & { sources?: Array<{ node?: Element }> }).sources ?? []).map(source => source.node?.className || source.node?.nodeName || 'unknown').join('|')}`);
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?noloader=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.heroS')).toBeVisible();
    await expect(page.locator('#ld')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const layout = await page.evaluate(() => ({ value: (window as Window & { __layoutShift?: number }).__layoutShift ?? 0, sources: (window as Window & { __layoutShiftSources?: string[] }).__layoutShiftSources ?? [] }));
    expect(layout.value, layout.sources.join(', ')).toBeLessThan(0.05);
  });
});
