import { describe, expect, it } from 'vitest';
import { simulateMatch } from '../../src/game/sim/headless';
import { GameSession } from '../../src/game/session/GameSession';
import { NO_META } from '../../src/config/game.config';
import { MAPS } from '../../src/config/maps.config';
import { CHARACTERS } from '../../src/config/characters.config';
import { defaultSave } from '../../src/storage/schema';
import { applyMatchResult } from '../../src/progression/progression';
import { sanitizeSave } from '../../src/storage/validate';
import { makeSession, run } from '../helpers/session';

describe('full match flow', () => {
  it('a classic match runs to an outcome and produces a coherent result', () => {
    const r = simulateMatch({ seed: 3 });
    expect(['victory', 'survival', 'defeat']).toContain(r.outcome);
    expect(r.time).toBeGreaterThan(0);
    expect(r.time).toBeLessThanOrEqual(180.1);
    expect(r.kills).toBeGreaterThan(50);
    expect(r.level).toBeGreaterThan(3);
    const sum = r.damageByWeapon.reduce((n, d) => n + d.damage, 0);
    expect(Math.abs(sum - r.totalDamage)).toBeLessThan(r.totalDamage * 0.05 + 5);
    if (r.outcome === 'defeat') expect(r.deathCause).toBeTruthy();
  }, 60000);

  it('is deterministic for the same seed', () => {
    const a = simulateMatch({ seed: 11, maxTime: 60 });
    const b = simulateMatch({ seed: 11, maxTime: 60 });
    expect(a.kills).toBe(b.kills);
    expect(a.totalDamage).toBe(b.totalDamage);
    expect(a.upgradesPicked).toEqual(b.upgradesPicked);
  }, 60000);

  it('every character and map starts and runs 20s without errors', () => {
    for (const c of CHARACTERS)
      for (const m of MAPS) {
        const s = makeSession({ character: c.id, map: m.id, seed: 2 });
        run(s, 20);
        expect(s.world.player.weapons.length).toBeGreaterThan(0);
        expect(Number.isFinite(s.world.player.hp)).toBe(true);
        s.dispose();
      }
  }, 120000);

  it('all modes start; boss rush and endless are untimed', () => {
    for (const mode of ['classic', 'daily', 'endless', 'bossRush', 'oneWeapon', 'hardcore'] as const) {
      const s = makeSession({ mode });
      run(s, 5);
      expect(s.phase === 'playing' || s.phase === 'levelup').toBe(true);
      expect(s.timed).toBe(mode !== 'endless' && mode !== 'bossRush');
    }
  });

  it('survival is reached at 180s when the player cannot die', () => {
    const s = makeSession({ seed: 4 });
    s.world.player.invulnT = Infinity;
    run(s, 181);
    expect(s.phase).toBe('ended');
    expect(['survival', 'victory']).toContain(s.result!.outcome);
  }, 60000);
});

describe('lifecycle', () => {
  it('pause freezes simulation; resume grants grace', () => {
    const s = makeSession();
    run(s, 1);
    s.pause();
    const t = s.time;
    for (let i = 0; i < 60; i++) s.step({ moveX: 1, moveY: 0, skill: false });
    expect(s.time).toBe(t);
    s.resume();
    expect(s.world.player.invulnT).toBeGreaterThan(0);
  });
  it('end() is idempotent; quit counts as defeat', () => {
    const s = makeSession();
    let ends = 0;
    s.bus.on('GAME_ENDED', () => ends++);
    s.quit();
    s.end('victory');
    expect(ends).toBe(1);
    expect(s.result!.outcome).toBe('defeat');
  });
  it('restart leaves no state behind (dispose releases pools and listeners)', () => {
    const s = makeSession();
    s.bus.on('ENEMY_KILLED', () => undefined);
    run(s, 30);
    expect(s.world.enemies.active).toBeGreaterThan(0);
    s.dispose();
    expect(s.world.enemies.active).toBe(0);
    expect(s.world.projectiles.active).toBe(0);
    expect(s.world.pickups.active).toBe(0);
    expect(s.bus.listenerCount()).toBe(0);
    const fresh = new GameSession(
      { mode: 'classic', character: 'rookie', map: 'city', difficulty: 'normal', seed: 1, meta: NO_META },
      undefined,
      { countdown: 0 },
    );
    expect(fresh.time).toBe(0);
    expect(fresh.world.stats.kills).toBe(0);
  });
  it('countdown precedes play', () => {
    const s = new GameSession({
      mode: 'classic',
      character: 'rookie',
      map: 'city',
      difficulty: 'normal',
      seed: 1,
      meta: NO_META,
    });
    expect(s.phase).toBe('countdown');
    run(s, 3.1);
    expect(s.phase === 'playing' || s.phase === 'levelup').toBe(true);
  });
});

describe('persistence integration', () => {
  it('match result -> save -> JSON -> sanitize keeps progress', () => {
    const save = defaultSave();
    const r = simulateMatch({ seed: 2, maxTime: 60 });
    applyMatchResult(save, r);
    const reloaded = sanitizeSave(JSON.parse(JSON.stringify(save)));
    expect(reloaded.coins).toBe(save.coins);
    expect(reloaded.lifetime.kills).toBe(r.kills);
    expect(reloaded.history.length).toBe(1);
  }, 60000);
});
