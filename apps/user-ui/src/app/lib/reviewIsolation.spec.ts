import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function specs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (['.next', 'node_modules', 'dist', 'coverage', 'test-output'].includes(entry.name)) return [];
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? specs(path) : /\.(spec|test)\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

function risksCustomerReviews(source: string) {
  const target = /pepsi-coke|6af542f2f7dea1832f9cd206/i;
  const reviewWrite = /(?:submit|save|delete|create|edit)\s+(?:a |your )?review|review\.(?:create|upsert|update|delete)|reviewsApi\.(?:create|update|delete)|\.(?:post|put|patch|delete)\s*\([^\n]*(?:reviews|reviewPath)|method:\s*['"](?:POST|PUT|DELETE)['"][^\n]*review/i;
  return target.test(source) && reviewWrite.test(source);
}

it('isolates review mutation specs from the live Pepsi product', () => {
  const root = resolve(__dirname, '../../../../../apps');
  const files = specs(root).filter(file => file !== __filename);
  expect(files.filter(file => risksCustomerReviews(readFileSync(file, 'utf8')))).toEqual([]);
  expect(risksCustomerReviews("get('pepsi-coke'); api.post(reviewPath, payload)")).toBe(true);
  expect(risksCustomerReviews("get('pepsi-coke'); api.post('/api/cart/items')")).toBe(false);
});
