import { defineConfig, devices } from '@playwright/test';

/**
 * E2E runs against the production build (vite preview) so the service worker, CSP and
 * offline behaviour are exercised exactly as deployed.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], locale: 'en-US' } },
    { name: 'mobile-portrait', use: { ...devices['Pixel 7'], locale: 'zh-TW' } },
    { name: 'mobile-landscape', use: { ...devices['Pixel 7 landscape'], locale: 'en-US' } },
  ],
});
