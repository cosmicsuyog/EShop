import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({ ...base, testMatch: 'phase5b1*.spec.ts', timeout: 120000, expect: { timeout: 15000 }, outputDir: '../../test-output/phase5b1/traces' });
