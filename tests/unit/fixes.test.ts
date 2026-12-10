/**
 * Regression tests for bugs found in the v0.2.0 code review (see CHANGELOG 0.2.1).
 */
import { describe, expect, it } from 'vitest';
import { BOSS_BY_ID } from '../../src/config/bosses.config';
import { ENEMY_BY_ID } from '../../src/config/enemies.config';
import { cloneBalance } from '../../src/config/balance.config';
import { NO_META } from '../../src/config/game.config';
import { GameSession } from '../../src/game/session/GameSession';
import { activateSkill } from '../../src/game/systems/player';
import { dropLoot, spawnPickup, updatePickups } from '../../src/game/systems/loot';
import { spawnEnemy } from '../../src/game/systems/enemies';
import { killEnemy } from '../../src/game/systems/combat';
import { queueBoss, updateBosses, updateBossQueue } from '../../src/game/systems/boss';
import { nextQuality } from '../../src/game/GameEngine';
import { causeName } from '../../src/utils/format';
import { makeT } from '../../src/i18n';
import { NO_INPUT } from '../../src/game/input/PlayerInput';
import { clearEnemies, makeSession, run } from '../helpers/session';

const idle = () => ({ moveX: 0, moveY: 0, skill: false });

describe('ninja blink', () => {
  it('blinks straight up its full radius when facing up', () => {
    const s = makeSession({ character: 'ninja' });
    clearEnemies(s);
    const p = s.world.player;
    p.facingX = 0;
    p.facingY = -1;
    p.skillCd = 0;
    const [x0, y0] = [p.x, p.y];
    expect(activateSkill(s.world)).toBe(true);
    expect(p.x).toBeCloseTo(x0);
    expect(Math.hypot(p.x - x0, p.y - y0)).toBeLessThanOrEqual(p.char.skill.radius + 0.001);
    expect(p.y).toBeLessThan(y0);
  });
});

describe('hardcore: no healing of any kind', () => {
  it('supply drop gives gold but no HP in hardcore, heals otherwise', () => {
    for (const mode of ['hardcore', 'classic'] as const) {
      const s = makeSession({ mode });
      clearEnemies(s);
      const w = s.world;
      const p = w.player;
      p.hp = 50;
      const gold = w.stats.gold;
      spawnPickup(w, 'supply', p.x, p.y, 1);
      updatePickups(w, 1 / 60);
      expect(w.stats.gold).toBe(gold + 15);
      if (mode === 'hardcore') expect(p.hp).toBe(50);
      else expect(p.hp).toBeGreaterThan(50);
    }
  });
  it("Rookie's Adrenaline does not heal in hardcore", () => {
    const s = makeSession({ mode: 'hardcore', character: 'rookie' });
    clearEnemies(s);
    const p = s.world.player;
    p.hp = 50;
    p.invulnT = 1e9;
    s.world.budget = -1e9; // no spawns
    p.skillCd = 0;
    s.step({ moveX: 0, moveY: 0, skill: true });
    for (let i = 0; i < 240; i++) s.step(idle());
    expect(p.hp).toBe(50);
  });
});

describe('gold multiplier', () => {
  it('Gold Rush multiplies coin value, not the drop chance (drops identical for the same seed)', () => {
    const drops = (goldMod: number) => {
      const s = makeSession({ seed: 9 });
      clearEnemies(s);
      const w = s.world;
      w.mods.gold = goldMod;
      w.pickups.releaseAll();
      for (let i = 0; i < 400; i++) dropLoot(w, spawnEnemy(w, ENEMY_BY_ID.walker, 500, 500)!);
      return w.pickups.items.filter((p) => p.active && p.kind === 'gold').length;
    };
    expect(drops(3)).toBe(drops(1));
  });
});

describe('pickup pool never drops XP or chests', () => {
  it('recycles old coins when the pool is full', () => {
    const s = makeSession();
    clearEnemies(s);
    const w = s.world;
    w.player.x = w.player.y = 0;
    while (w.pickups.acquire()) {
      /* fill */
    }
    for (const it of w.pickups.items) {
      it.kind = 'gold';
      it.x = 3000;
      it.y = 3000;
      it.pulled = false;
    }
    const elite = spawnEnemy(w, ENEMY_BY_ID.walker, 2000, 2000, true)!;
    killEnemy(w, elite);
    const kinds = w.pickups.items.filter((p) => p.active).map((p) => p.kind);
    expect(kinds).toContain('chest');
    expect(kinds).toContain('gem');
    expect(w.pickups.active).toBe(w.pickups.capacity);
  });
});

describe('boss sweeping laser', () => {
  it('rotate > 0 fires three telegraphed volleys', () => {
    const s = makeSession({ map: 'lab' });
    clearEnemies(s);
    const w = s.world;
    w.hazards.releaseAll();
    queueBoss(w, BOSS_BY_ID.mechAbomination, false);
    for (let i = 0; i < 600 && w.bosses.length === 0; i++) updateBossQueue(w, 1 / 60);
    const b = w.bosses[0];
    b.hp = b.maxHp * 0.4; // phase 2: laser with rotate 0.5, 5 beams
    b.boss!.phase = 1;
    b.boss!.patternIndex = 0;
    b.boss!.mode = 'chase';
    b.boss!.t = 0;
    updateBosses(w, 1 / 60);
    const lasers = w.hazards.items.filter((h) => h.active && h.kind === 'laser');
    expect(lasers.length).toBe(15);
    expect(lasers.every((h) => h.delay > 0)).toBe(true); // all telegraphed first
  });
});

describe('boss burn damage', () => {
  it('counts towards damage dealt and never kills', () => {
    const s = makeSession();
    clearEnemies(s);
    const w = s.world;
    queueBoss(w, BOSS_BY_ID.mutantKing, false);
    for (let i = 0; i < 600 && w.bosses.length === 0; i++) updateBossQueue(w, 1 / 60);
    const b = w.bosses[0];
    const before = w.stats.damageDealt;
    b.burnT = 5;
    b.burnDps = 100;
    for (let i = 0; i < 60; i++) updateBosses(w, 1 / 60);
    expect(w.stats.damageDealt - before).toBeCloseTo(50, 0);
    b.hp = 2;
    for (let i = 0; i < 60; i++) updateBosses(w, 1 / 60);
    expect(b.hp).toBe(1);
  });
});

describe('banish during Weapon Discovery', () => {
  it('replacement is also a new weapon', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = makeSession({ seed });
      const w = s.world;
      w.pendingDiscovery = 1;
      w.pendingLevelUps = 1;
      s.step(NO_INPUT);
      expect(s.phase).toBe('levelup');
      expect(s.banish(0)).toBe(true);
      expect(s.levelUpOptions!.every((o) => o.type === 'newWeapon')).toBe(true);
    }
  });
});

describe('session start with queued level-ups (boss rush)', () => {
  it('opens the selection once, without simulating a tick', () => {
    const s = makeSession({ mode: 'bossRush' });
    let opened = 0;
    s.bus.on('PLAYER_LEVEL_UP', () => opened++);
    s.step(NO_INPUT);
    expect(s.phase).toBe('levelup');
    expect(opened).toBe(1);
    expect(s.time).toBe(0);
  });
});

describe('custom balance safety (Balance Lab)', () => {
  it('final boss still spawns when it is due while the mini boss is pending', () => {
    const b = cloneBalance();
    b.miniBossAt = 75;
    b.bossAt = 75;
    const s = new GameSession(
      { mode: 'classic', character: 'rookie', map: 'city', difficulty: 'normal', seed: 1, meta: NO_META },
      b,
      { countdown: 0 },
    );
    s.world.player.invulnT = 1e9;
    const spawned: boolean[] = [];
    s.bus.on('BOSS_SPAWNED', (e) => spawned.push(e.mini));
    run(s, 90);
    expect(spawned).toContain(true);
    expect(spawned).toContain(false);
  });
  it('endless survives a balance with fewer than 5 stages', () => {
    const b = cloneBalance();
    b.stages = b.stages.slice(0, 2);
    const s = new GameSession(
      { mode: 'endless', character: 'rookie', map: 'city', difficulty: 'normal', seed: 1, meta: NO_META },
      b,
      { countdown: 0 },
    );
    s.world.player.invulnT = 1e9;
    expect(() => run(s, 185)).not.toThrow();
  });
});

describe('adaptive quality', () => {
  it('does not degrade a 30 fps-capped device with an idle CPU', () => {
    expect(nextQuality('high', 3, 33.3, 1000)).toBe('high');
  });
  it('degrades on real load or below 25 fps, recovers when idle', () => {
    expect(nextQuality('high', 14, 20, 1000)).toBe('medium');
    expect(nextQuality('medium', 4, 45, 1000)).toBe('low');
    expect(nextQuality('low', 3, 33.3, 1000)).toBe('medium');
    expect(nextQuality('low', 3, 33.3, 100)).toBe('low'); // not before enough frames
  });
});

describe('death cause names', () => {
  it('translates hazards, events and quit in both languages', () => {
    for (const lang of ['en', 'zh-TW'] as const) {
      const t = makeT(lang);
      for (const id of [
        'labLaser',
        'frozenHazard',
        'desertHazard',
        'spaceHazard',
        'meteorShower',
        'quit',
        'walker',
        'mutantKing',
      ])
        expect(causeName(id, t)).not.toBe(id);
      expect(causeName('somethingNew', t)).toBe(t('cause.unknown'));
    }
  });
});
