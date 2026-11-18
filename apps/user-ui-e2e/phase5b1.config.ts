import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './src', testMatch: 'phase5b1*.spec.ts', workers: 1, fullyParallel: false,
  timeout: 120000, expect: { timeout: 15000 }, reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  outputDir: '../../test-output/phase5b1/traces',
});
