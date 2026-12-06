import { expect, test as base } from '@playwright/test';

const allowedConsoleErrors: RegExp[] = [];

export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    const record = (value: string) => {
      if (!allowedConsoleErrors.some(pattern => pattern.test(value))) errors.push(value);
    };
    page.on('pageerror', error => record(`pageerror: ${error.message}`));
    page.on('console', message => { if (message.type() === 'error') record(`console.error: ${message.text()}`); });
    await use(errors);
    expect(errors).toEqual([]);
  },
});

export { expect };
