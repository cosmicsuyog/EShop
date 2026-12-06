import { defineConfig, devices } from '@playwright/test';
import { storefront, gateway } from './src/helpers/environment';

export default defineConfig({
  testDir: './src',
  fullyParallel: false,
  reporter: 'list',
  retries: 0,
  workers: 1,
  use: {
    baseURL: storefront,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'node ../../node_modules/next/dist/bin/next dev ../../apps/user-ui --hostname localhost --port 3100',
    url: storefront + '/login',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXT_DIST_DIR: '.next-e2e',
      NEXT_PUBLIC_API_GATEWAY_URL: gateway,
      API_GATEWAY_URL: gateway,
      NEXT_PUBLIC_USER_UI_URL: storefront,
      NEXT_PUBLIC_SELLER_UI_URL: process.env.NEXT_PUBLIC_SELLER_UI_URL ?? 'http://localhost:3001',
      NX_DAEMON: 'false',
      NX_ISOLATE_PLUGINS: 'false',
    },
  },
});
