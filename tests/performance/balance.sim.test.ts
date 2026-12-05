import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { simulateMatch } from '../../src/game/sim/headless';

/**
 * Balance smoke report: the rule-based AutoPlayer plays real matches headlessly.
 * The bot is weaker than a human (no dodging of telegraphs), so this only guards against
 * runaway regressions (e.g. everybody dies in 30 s, or nobody ever takes damage).
 * Override with CHARS=rookie,gunslinger MAPS=city,lab SEEDS=8 npm run sim
 */
test('balance smoke', () => {
  const chars = (process.env.CHARS ?? 'rookie').split(',');
  const maps = (process.env.MAPS ?? 'city').split(',');
  const seeds = Number(process.env.SEEDS ?? 4);
  const rows = [];
  for (const character of chars)
    for (const map of maps)
      for (let seed = 1; seed <= seeds; seed++) {
        const r = simulateMatch({ seed, character, map });
        const row = {
          character,
          map,
          seed,
          outcome: r.outcome,
          time: r.time,
          level: r.level,
          kills: r.kills,
          damageTaken: r.damageTaken,
          evolutions: r.evolutions,
          deathCause: r.deathCause ?? null,
          bossHpLeft: r.bossHpLeft ?? null,
        };
        rows.push(row);
        console.log(JSON.stringify(row));
      }
  mkdirSync('perf-results', { recursive: true });
  writeFileSync('perf-results/balance.json', JSON.stringify(rows, null, 2));
  const times = rows.map((r) => r.time).sort((a, b) => a - b);
  expect(times[Math.floor(times.length / 2)]).toBeGreaterThan(60); // median run lasts past the first minute
  // the horde is a threat (a strong build can occasionally finish untouched, so check the majority)
  expect(rows.filter((r) => r.damageTaken > 0).length).toBeGreaterThanOrEqual(Math.ceil(rows.length * 0.75));
  expect(rows.every((r) => r.level >= 5)).toBe(true); // progression happens
}, 300000);
