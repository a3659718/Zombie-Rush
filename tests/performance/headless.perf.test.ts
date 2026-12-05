import { describe, expect, it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { GameSession } from '../../src/game/session/GameSession';
import { NO_META } from '../../src/config/game.config';
import { NO_INPUT } from '../../src/game/input/PlayerInput';
import { mean, percentile } from '../../src/game/core/PerformanceMonitor';

/**
 * Headless simulation cost (no rendering) at fixed enemy counts.
 * These are REAL measurements on whatever machine runs the test; results are written to
 * perf-results/headless.json. Thresholds are deliberately loose (CI machines vary):
 * they only catch order-of-magnitude regressions.
 */
const COUNTS = [100, 300, 500, 1000];
const rows: Record<string, unknown>[] = [];

describe('headless simulation performance', () => {
  for (const n of COUNTS) {
    it(`${n} enemies`, () => {
      const s = new GameSession(
        {
          mode: 'classic',
          character: 'rookie',
          map: 'city',
          difficulty: 'normal',
          seed: 1,
          meta: NO_META,
          benchmark: { enemies: n, projectiles: Math.round(n / 2) },
        },
        undefined,
        { countdown: 0 },
      );
      // warm-up (fill + JIT)
      for (let i = 0; i < 120; i++) {
        if (s.phase === 'levelup') s.chooseUpgrade(0);
        s.step(NO_INPUT);
      }
      const times: number[] = [];
      for (let i = 0; i < 600; i++) {
        if (s.phase === 'levelup') s.chooseUpgrade(0);
        const t0 = performance.now();
        s.step(NO_INPUT);
        times.push(performance.now() - t0);
      }
      const row = {
        enemies: n,
        activeEnemies: s.world.enemies.active,
        activeProjectiles: s.world.projectiles.active,
        avgMs: +mean(times).toFixed(3),
        p95Ms: +percentile(times, 95).toFixed(3),
        p99Ms: +percentile(times, 99).toFixed(3),
        maxMs: +Math.max(...times).toFixed(3),
        collisionChecksPerTick: Math.round(s.world.stats.collisionChecks / s.world.tick),
      };
      rows.push(row);
      console.log(JSON.stringify(row));
      expect(s.world.enemies.active).toBeGreaterThanOrEqual(n * 0.95);
      // a 60 Hz tick has a 16.7 ms budget; the sim alone must stay well inside it
      expect(row.avgMs).toBeLessThan(n <= 500 ? 8 : 16);
      if (n === COUNTS[COUNTS.length - 1]) {
        mkdirSync('perf-results', { recursive: true });
        writeFileSync(
          'perf-results/headless.json',
          JSON.stringify(
            { node: process.version, platform: process.platform, at: new Date().toISOString(), rows },
            null,
            2,
          ),
        );
      }
    }, 60000);
  }
});
