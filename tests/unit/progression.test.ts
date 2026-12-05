import { describe, expect, it } from 'vitest';
import { PASSIVE_BY_ID } from '../../src/config/passives.config';
import { WEAPON_MAX_LEVEL } from '../../src/config/weapons.config';
import { BOSS_BY_ID } from '../../src/config/bosses.config';
import { damageEnemy } from '../../src/game/systems/combat';
import { applyOption, candidateOptions, rollOptions } from '../../src/game/systems/upgrades';
import { evolveWeapon, openChest } from '../../src/game/systems/evolution';
import { queueBoss, updateBosses, updateBossQueue } from '../../src/game/systems/boss';
import { updateDirector } from '../../src/game/systems/director';
import { recomputeStats } from '../../src/game/systems/upgrades';
import { Rng } from '../../src/game/core/rng';
import { clearEnemies, makeSession } from '../helpers/session';

describe('upgrade selection', () => {
  it('rolls 3 distinct options, deterministic per seed', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = makeSession({ seed });
      const a = rollOptions(s.world, { banished: new Set() }, new Rng(seed));
      const b = rollOptions(s.world, { banished: new Set() }, new Rng(seed));
      expect(a.length).toBe(3);
      expect(new Set(a.map((o) => o.id)).size).toBe(3);
      expect(a.map((o) => o.id)).toEqual(b.map((o) => o.id));
    }
  });
  it('never offers banished, banned or maxed items', () => {
    const s = makeSession({ bannedWeapons: ['shotgun'] });
    const w = s.world;
    w.player.weapons[0].level = WEAPON_MAX_LEVEL;
    const c = candidateOptions(w, { banished: new Set(['lightning']) });
    const ids = c.map((x) => x.opt.id);
    expect(ids).not.toContain('shotgun');
    expect(ids).not.toContain('lightning');
    expect(c.some((x) => x.opt.type === 'weaponUpgrade' && x.opt.id === 'pistol')).toBe(false);
  });
  it('falls back to recovery/gold when nothing is left', () => {
    const s = makeSession({ mode: 'oneWeapon' });
    const w = s.world;
    w.player.weapons[0].level = WEAPON_MAX_LEVEL;
    w.player.weapons[0].def = { ...w.player.weapons[0].def, evolved: true };
    const all = new Set(Object.keys(PASSIVE_BY_ID));
    const opts = rollOptions(w, { banished: all }, new Rng(1));
    expect(opts.map((o) => o.type).sort()).toEqual(['gold', 'recovery']);
  });
  it('one-weapon mode never offers a second weapon', () => {
    const s = makeSession({ mode: 'oneWeapon' });
    expect(candidateOptions(s.world, { banished: new Set() }).some((c) => c.opt.type === 'newWeapon')).toBe(
      false,
    );
  });
  it('applyOption upgrades weapons and passives', () => {
    const s = makeSession();
    const w = s.world;
    const lvl = w.player.weapons[0].level;
    applyOption(w, {
      type: 'weaponUpgrade',
      id: 'pistol',
      rarity: 'common',
      level: lvl,
      nextLevel: lvl + 1,
      icon: '',
      deltas: [],
    });
    expect(w.player.weapons[0].level).toBe(lvl + 1);
    const hp = w.player.maxHp;
    applyOption(w, {
      type: 'newPassive',
      id: 'maxHp',
      rarity: 'common',
      level: 0,
      nextLevel: 1,
      icon: '',
      deltas: [],
    });
    expect(w.player.passives.length).toBe(1);
    expect(w.player.maxHp).toBeGreaterThan(hp);
  });
  it('session level-up flow: choose, reroll, skip, banish', () => {
    const s = makeSession();
    s.world.pendingLevelUps = 3;
    s.step({ moveX: 0, moveY: 0, skill: false });
    expect(s.phase).toBe('levelup');
    expect(s.reroll()).toBe(true);
    const r = s.rerolls;
    const banishable = s.levelUpOptions!.findIndex((o) => o.type === 'newWeapon' || o.type === 'newPassive');
    if (banishable >= 0) {
      const id = s.levelUpOptions![banishable].id;
      expect(s.banish(banishable)).toBe(true);
      expect(s.levelUpOptions!.map((o) => o.id)).not.toContain(id);
    }
    expect(s.chooseUpgrade(0)).toBe(true);
    expect(s.phase).toBe('levelup'); // still 2 queued
    expect(s.skip()).toBe(true);
    expect(s.chooseUpgrade(1)).toBe(true);
    expect(s.phase).toBe('playing');
    expect(s.rerolls).toBe(r);
    expect(s.chooseUpgrade(0)).toBe(false);
  });
});

describe('evolution', () => {
  it('requires max weapon level and the passive; evolves once', () => {
    const s = makeSession();
    const w = s.world;
    const wi = w.player.weapons[0];
    expect(evolveWeapon(w, wi)).toBe(false);
    wi.level = WEAPON_MAX_LEVEL;
    expect(evolveWeapon(w, wi)).toBe(false);
    w.player.passives.push({ def: PASSIVE_BY_ID.attackSpeed, level: 1 });
    recomputeStats(w);
    expect(evolveWeapon(w, wi)).toBe(true);
    expect(wi.def.id).toBe('gatlingStorm');
    expect(w.stats.evolutions).toEqual(['gatlingStorm']);
    expect(evolveWeapon(w, wi)).toBe(false);
  });
  it('chest evolves an eligible weapon', () => {
    const s = makeSession();
    const w = s.world;
    w.player.weapons[0].level = WEAPON_MAX_LEVEL;
    w.player.passives.push({ def: PASSIVE_BY_ID.attackSpeed, level: 1 });
    openChest(w);
    expect(w.player.weapons[0].def.id).toBe('gatlingStorm');
  });
});

describe('horde director', () => {
  it('spends budget and respects the active cap', () => {
    const s = makeSession();
    const w = s.world;
    clearEnemies(s);
    w.budget = 0;
    updateDirector(w, 0); // no budget: no spawns
    expect(w.enemies.active).toBe(0);
    w.budget = 60;
    updateDirector(w, 0);
    expect(w.enemies.active).toBeGreaterThan(0);
    expect(w.budget).toBeLessThan(60);
    for (let i = 0; i < 200; i++) {
      w.budget = 60;
      updateDirector(w, 1 / 60);
    }
    expect(w.enemies.active).toBeLessThanOrEqual(w.enemyMaxActive);
  });
  it('spawns the same enemies for the same seed', () => {
    const sig = (seed: number) => {
      const s = makeSession({ seed });
      for (let i = 0; i < 600; i++) {
        if (s.phase === 'levelup') s.chooseUpgrade(0);
        s.step({ moveX: 0, moveY: 0, skill: false });
      }
      return s.world.enemies.items
        .filter((e) => e.active)
        .map((e) => `${e.def.id}:${Math.round(e.x)}`)
        .join(',');
    };
    expect(sig(5)).toBe(sig(5));
    expect(sig(5)).not.toBe(sig(6));
  });
});

describe('boss FSM', () => {
  it('spawns after warning, transitions phase below threshold', () => {
    const s = makeSession();
    const w = s.world;
    clearEnemies(s);
    const events: number[] = [];
    s.bus.on('BOSS_PHASE_CHANGED', (e) => events.push(e.phase));
    queueBoss(w, BOSS_BY_ID.mutantKing, false);
    expect(w.bosses.length).toBe(0);
    for (let i = 0; i < 600 && w.bosses.length === 0; i++) updateBossQueue(w, 1 / 60);
    expect(w.bosses.length).toBe(1);
    const b = w.bosses[0];
    expect(b.boss!.mode).toBe('intro');
    for (let i = 0; i < 120; i++) updateBosses(w, 1 / 60);
    expect(b.boss!.mode).not.toBe('intro');
    b.hp = b.maxHp * 0.4;
    updateBosses(w, 1 / 60);
    expect(b.boss!.mode).toBe('transition');
    expect(events).toEqual([2]);
  });
  it('defeating the final boss ends the match in victory', () => {
    const s = makeSession();
    const w = s.world;
    clearEnemies(s);
    w.finalBossSpawned = true;
    w.miniBossSpawned = true;
    queueBoss(w, BOSS_BY_ID.mutantKing, false);
    for (let i = 0; i < 600 && w.bosses.length === 0; i++) updateBossQueue(w, 1 / 60);
    const b = w.bosses[0];
    for (let i = 0; i < 200; i++) updateBosses(w, 1 / 60);
    b.boss!.mode = 'chase';
    const bossKills: string[] = [];
    s.bus.on('BOSS_DEFEATED', (e) => bossKills.push(e.id));
    b.hp = 1;
    damageEnemy(w, b, 10, null, 0, 0, 0, 0);
    expect(w.finalBossDefeated).toBe(true);
    expect(w.stats.bossKills).toBe(1);
    s.step({ moveX: 0, moveY: 0, skill: false });
    expect(s.phase).toBe('ended');
    expect(s.result!.outcome).toBe('victory');
    expect(bossKills).toEqual(['mutantKing']);
  });
});
