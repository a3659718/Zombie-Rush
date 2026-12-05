import { expect, type Page } from '@playwright/test';

export interface DebugEngine {
  timeScale: number;
  session: {
    phase: string;
    time: number;
    world: {
      player: { x: number; y: number; hp: number; maxHp: number; invulnT: number; level: number };
      pendingLevelUps: number;
    };
    end(o: string): void;
    chooseUpgrade(i: number): boolean;
  };
}

/** Collects console errors and uncaught exceptions for the test. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

export async function startMatch(page: Page): Promise<void> {
  await page.goto('/?debug=1');
  await page.getByTestId('play-now').click();
  await expect(page.getByTestId('hud')).toBeVisible();
  await page.waitForFunction(() => {
    const e = (window as unknown as { __ZR_DEBUG__?: { engine?: DebugEngine } }).__ZR_DEBUG__?.engine;
    return !!e && e.session.phase !== 'countdown';
  });
  // make runs deterministic-ish for UI tests: the player cannot die unless a test wants it
  await page.evaluate(() => {
    const e = (window as unknown as { __ZR_DEBUG__: { engine: DebugEngine } }).__ZR_DEBUG__.engine;
    e.session.world.player.invulnT = 1e9;
  });
}

export function engineEval<T>(page: Page, fn: (e: DebugEngine) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__ZR_DEBUG__.engine)`) as Promise<T>;
}
