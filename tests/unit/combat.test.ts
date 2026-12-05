import { describe, expect, it } from 'vitest';
import { ENEMY_BY_ID } from '../../src/config/enemies.config';
import { WEAPON_BY_ID, WEAPON_MAX_LEVEL } from '../../src/config/weapons.config';
import { CHARACTER_BY_ID } from '../../src/config/characters.config';
import { NO_META } from '../../src/config/game.config';
import {
  damageEnemy,
  damagePlayer,
  enemiesInRadius,
  healPlayer,
  killEnemy,
} from '../../src/game/systems/combat';
import { spawnEnemy } from '../../src/game/systems/enemies';
import { addXp } from '../../src/game/systems/loot';
import { computePlayerStats, effectiveWeaponStats, weaponLevelStats } from '../../src/game/systems/stats';
import { PASSIVE_BY_ID, STAT_CAPS } from '../../src/config/passives.config';
import { xpToNext } from '../../src/config/balance.config';
import { clearEnemies, makeSession } from '../helpers/session';

describe('damage & death', () => {
  it('applies damage without crit when crit chance is 0', () => {
    const s = makeSession();
    clearEnemies(s);
    const e = spawnEnemy(s.world, ENEMY_BY_ID.walker, 100, 0)!;
    const hp = e.hp;
    const dealt = damageEnemy(s.world, e, 5, null, 0, 0, 0, 0);
    expect(dealt).toBe(5);
    expect(e.hp).toBe(hp - 5);
  });
  it('crit multiplies by critDamage', () => {
    const s = makeSession();
    clearEnemies(s);
    const e = spawnEnemy(s.world, ENEMY_BY_ID.tank, 100, 0)!;
    const dealt = damageEnemy(s.world, e, 10, null, 1, 0, 0, 0);
    expect(dealt).toBeCloseTo(10 * s.world.player.stats.critDamage);
  });
  it('an enemy dies exactly once (kill count + loot)', () => {
    const s = makeSession();
    clearEnemies(s);
    const e = spawnEnemy(s.world, ENEMY_BY_ID.walker, 100, 0)!;
    const pickupsBefore = s.world.pickups.active;
    damageEnemy(s.world, e, 99999, null, 0, 0, 0, 0);
    damageEnemy(s.world, e, 99999, null, 0, 0, 0, 0);
    killEnemy(s.world, e);
    expect(s.world.stats.kills).toBe(1);
    expect(s.world.pickups.active).toBeGreaterThan(pickupsBefore);
    expect(s.world.pickups.active - pickupsBefore).toBeLessThanOrEqual(3);
  });
  it('dying enemies take no further damage', () => {
    const s = makeSession();
    clearEnemies(s);
    const e = spawnEnemy(s.world, ENEMY_BY_ID.walker, 100, 0)!;
    killEnemy(s.world, e);
    expect(damageEnemy(s.world, e, 10, null, 0, 0, 0, 0)).toBe(0);
  });
});

describe('player damage', () => {
  it('armor reduces damage, iframes block repeat hits, heal is capped', () => {
    const s = makeSession();
    const p = s.world.player;
    p.invulnT = 0;
    p.iframes = 0;
    const hp = p.hp;
    damagePlayer(s.world, 20, 'test');
    const lost = hp - p.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThanOrEqual(20);
    const hp2 = p.hp;
    damagePlayer(s.world, 20, 'test');
    expect(p.hp).toBe(hp2); // iframes
    healPlayer(s.world, 99999);
    expect(p.hp).toBe(p.maxHp);
  });
  it('lethal damage marks the player dead and the match ends as defeat', () => {
    const s = makeSession();
    const p = s.world.player;
    p.invulnT = 0;
    p.iframes = 0;
    damagePlayer(s.world, 99999, 'walker');
    expect(p.dead).toBe(true);
    s.step({ moveX: 0, moveY: 0, skill: false });
    expect(s.phase).toBe('ended');
    expect(s.result?.outcome).toBe('defeat');
    expect(s.result?.deathCause).toBe('walker');
  });
});

describe('collision queries', () => {
  it('enemiesInRadius finds enemies near a point', () => {
    const s = makeSession();
    clearEnemies(s);
    const w = s.world;
    spawnEnemy(w, ENEMY_BY_ID.walker, 50, 0);
    spawnEnemy(w, ENEMY_BY_ID.walker, 500, 0);
    w.grid.clear();
    for (const e of w.enemies.items) if (e.active) w.grid.insert(e.poolIndex, e.x, e.y);
    expect(enemiesInRadius(w, 0, 0, 100)).toBe(1);
    expect(enemiesInRadius(w, 0, 0, 1000)).toBe(2);
  });
});

describe('xp & levels', () => {
  it('xp thresholds increase monotonically', () => {
    const s = makeSession();
    let prev = 0;
    for (let l = 1; l < 40; l++) {
      const n = xpToNext(s.world.balance, l);
      expect(n).toBeGreaterThan(prev);
      prev = n;
    }
  });
  it('a big xp pickup queues multiple level-ups', () => {
    const s = makeSession();
    const w = s.world;
    const need = xpToNext(w.balance, 1) + xpToNext(w.balance, 2) + xpToNext(w.balance, 3);
    addXp(w, need + 0.01);
    expect(w.player.level).toBe(4);
    expect(w.pendingLevelUps).toBe(3);
  });
});

describe('stats & cooldown', () => {
  const rookie = CHARACTER_BY_ID.rookie;
  it('weapon levels add stats', () => {
    const def = WEAPON_BY_ID.pistol;
    const l1 = weaponLevelStats(def, 1);
    const l5 = weaponLevelStats(def, WEAPON_MAX_LEVEL);
    expect(l5.damage).toBeGreaterThanOrEqual(l1.damage);
    expect(l1).toEqual({ ...def.base });
  });
  it('attack speed passive lowers cooldown, never below the cap', () => {
    const def = WEAPON_BY_ID.pistol;
    const base = effectiveWeaponStats(def, 1, rookie, computePlayerStats(rookie, [], NO_META));
    const fast = effectiveWeaponStats(
      def,
      1,
      rookie,
      computePlayerStats(rookie, [{ def: PASSIVE_BY_ID.attackSpeed, level: 5 }], NO_META),
    );
    expect(fast.cooldown).toBeLessThan(base.cooldown);
    const extreme = computePlayerStats(rookie, [{ def: PASSIVE_BY_ID.attackSpeed, level: 5 }], NO_META);
    extreme.cdMult = 0.0001;
    expect(effectiveWeaponStats(def, 5, rookie, extreme).cooldown).toBeGreaterThanOrEqual(
      STAT_CAPS.minWeaponCooldown,
    );
  });
  it('might scales damage', () => {
    const def = WEAPON_BY_ID.pistol;
    const ps = computePlayerStats(rookie, [], NO_META);
    const a = effectiveWeaponStats(def, 1, rookie, ps).damage;
    ps.might *= 2;
    expect(effectiveWeaponStats(def, 1, rookie, ps).damage).toBeCloseTo(a * 2);
  });
});
