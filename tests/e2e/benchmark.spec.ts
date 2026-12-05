import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * Real in-browser benchmark (simulation + Canvas2D rendering) via the in-app Benchmark Mode.
 * Opt-in because it takes ~1 minute: BENCH=1 npx playwright test benchmark --project=desktop
 * Results go to perf-results/browser-<project>.json. Numbers depend on the machine and on
 * headless Chromium's software rendering; they are NOT representative of a phone.
 */
test('browser benchmark 100/300/500/1000 enemies', async ({ page }, info) => {
  test.skip(!process.env.BENCH, 'set BENCH=1 to run');
  test.setTimeout(180_000);
  const rows = [];
  for (const n of [100, 300, 500, 1000]) {
    await page.goto(`/?bench&enemies=${n}`);
    await page.getByTestId('bench-run').click();
    await page.waitForFunction(
      (k) => ((window as unknown as { __ZR_BENCH__?: unknown[] }).__ZR_BENCH__?.length ?? 0) >= k,
      1,
      { timeout: 30_000 },
    );
    const r = await page.evaluate(
      () => (window as unknown as { __ZR_BENCH__: Record<string, unknown>[] }).__ZR_BENCH__[0],
    );
    console.log(JSON.stringify(r));
    expect(r.peakEnemies).toBeGreaterThanOrEqual(n * 0.95);
    rows.push(r);
  }
  mkdirSync('perf-results', { recursive: true });
  writeFileSync(`perf-results/browser-${info.project.name}.json`, JSON.stringify(rows, null, 2));
});
