import { expect, test } from '@playwright/test';

test('PWA: manifest, service worker, offline reload', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'SW offline flow verified on Chromium');
  const res = await page.request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThan(0);

  await page.goto('/');
  await page.waitForFunction(
    async () => {
      const r = await navigator.serviceWorker?.getRegistration();
      return !!r?.active;
    },
    undefined,
    { timeout: 20_000 },
  );
  // reload once so the page is controlled and assets are cached
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('play-now')).toBeVisible();
  await page.getByTestId('play-now').click();
  await expect(page.getByTestId('hud')).toBeVisible();
  await context.setOffline(false);
});

test('CSP header/meta is present in the production build', async ({ page }) => {
  await page.goto('/');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).not.toContain('unsafe-eval');
});
