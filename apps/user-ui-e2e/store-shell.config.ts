import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './src', testMatch: 'store-shell.spec.ts', workers: 1, timeout: 120000,
  use: { baseURL: 'http://localhost:3000', screenshot: 'only-on-failure' },
  outputDir: '../../test-output/stage1/results',
});
