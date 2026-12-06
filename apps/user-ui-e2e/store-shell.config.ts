import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({ ...base, testMatch: 'store-shell.spec.ts', timeout: 120000, expect: { timeout: 15000 }, outputDir: '../../test-output/stage1/results' });
