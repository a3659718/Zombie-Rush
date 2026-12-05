import { GAME } from '../../config/game.config';
import { EVOLUTION_BY_WEAPON } from '../../config/evolutions.config';
import { PASSIVES, PASSIVE_BY_ID } from '../../config/passives.config';
import { BASE_WEAPONS, WEAPON_BY_ID, WEAPON_MAX_LEVEL } from '../../config/weapons.config';
import type { Rarity, WeaponStats } from '../../types/game';
import type { Rng } from '../core/rng';
import { emitFx, type Player, type World } from '../session/world';
import { computePlayerStats, effectiveWeaponStats, refreshWeapon } from './stats';
import { healPlayer } from './combat';

export type UpgradeType =
  'newWeapon' | 'weaponUpgrade' | 'newPassive' | 'passiveUpgrade' | 'recovery' | 'gold';

export interface StatDelta {
  stat: string;
  from: number;
  to: number;
}

export interface UpgradeOption {
  type: UpgradeType;
  id: string;
  rarity: Rarity;
  level: number; // current level (0 = not owned)
  nextLevel: number;
  icon: string;
  deltas: StatDelta[];
  /** For weapons: the evolution this leads to and whether requirements will be met */
  evolvesTo?: string;
  evolutionPassive?: string;
  evolutionReady?: boolean;
}

export interface UpgradeContext {
  banished: Set<string>;
  newWeaponsOnly?: boolean;
}

const WEAPON_DELTA_KEYS: (keyof WeaponStats)[] = [
  'damage',
  'cooldown',
  'count',
  'area',
  'pierce',
  'duration',
  'speed',
  'range',
];

function weaponDeltas(p: Player, id: string, level: number): StatDelta[] {
  const def = WEAPON_BY_ID[id];
  const next = effectiveWeaponStats(def, level + 1, p.char, p.stats);
  if (level === 0) {
    return [
      { stat: 'damage', from: 0, to: next.damage },
      { stat: 'cooldown', from: 0, to: next.cooldown },
    ];
  }
  const cur = effectiveWeaponStats(def, level, p.char, p.stats);
  const out: StatDelta[] = [];
  for (const k of WEAPON_DELTA_KEYS) {
    const a = cur[k] ?? 0;
    const b = next[k] ?? 0;
    if (Math.abs(a - b) > 1e-6) out.push({ stat: k, from: a, to: b });
  }
  return out;
}

function passiveDelta(id: string, level: number): StatDelta[] {
  const def = PASSIVE_BY_ID[id];
  return [{ stat: def.stat, from: def.perLevel * level, to: def.perLevel * (level + 1) }];
}

/** Builds every currently legal option with its selection weight. */
export function candidateOptions(w: World, ctx: UpgradeContext): { opt: UpgradeOption; weight: number }[] {
  const p = w.player;
  const b = w.balance;
  const out: { opt: UpgradeOption; weight: number }[] = [];
  const luck = p.stats.luck;
  const rw = (r: Rarity) => b.rarityWeights[r] * (r === 'common' ? 1 : luck);
  const oneWeapon = w.cfg.mode === 'oneWeapon';
  const weaponSlots = oneWeapon ? 1 : GAME.weaponSlots;
  const banned = new Set(w.cfg.bannedWeapons ?? []);

  // passives the owned weapons need for evolution get a bias
  const neededPassives = new Set<string>();
  for (const wi of p.weapons) {
    const r = EVOLUTION_BY_WEAPON[wi.def.id];
    if (r && !wi.def.evolved) neededPassives.add(r.passive);
  }
  const ownedPassiveIds = new Set(p.passives.map((x) => x.def.id));

  if (!ctx.newWeaponsOnly) {
    for (const wi of p.weapons) {
      if (wi.def.evolved || wi.level >= WEAPON_MAX_LEVEL) continue;
      const recipe = EVOLUTION_BY_WEAPON[wi.def.id];
      out.push({
        opt: {
          type: 'weaponUpgrade',
          id: wi.def.id,
          rarity: wi.def.rarity,
          level: wi.level,
          nextLevel: wi.level + 1,
          icon: wi.def.icon,
          deltas: weaponDeltas(p, wi.def.id, wi.level),
          evolvesTo: recipe?.result,
          evolutionPassive: recipe?.passive,
          evolutionReady: recipe
            ? wi.level + 1 >= WEAPON_MAX_LEVEL && ownedPassiveIds.has(recipe.passive)
            : undefined,
        },
        weight: rw(wi.def.rarity) * b.upgrade.ownedWeaponBias,
      });
    }
  }
  if (p.weapons.length < weaponSlots) {
    for (const def of BASE_WEAPONS) {
      if (ctx.banished.has(def.id) || banned.has(def.id)) continue;
      if (p.weapons.some((x) => x.def.id === def.id || EVOLUTION_BY_WEAPON[def.id]?.result === x.def.id))
        continue;
      const recipe = EVOLUTION_BY_WEAPON[def.id];
      out.push({
        opt: {
          type: 'newWeapon',
          id: def.id,
          rarity: def.rarity,
          level: 0,
          nextLevel: 1,
          icon: def.icon,
          deltas: weaponDeltas(p, def.id, 0),
          evolvesTo: recipe?.result,
          evolutionPassive: recipe?.passive,
          evolutionReady: false,
        },
        // early game: favour getting a second/third weapon
        weight: rw(def.rarity) * b.upgrade.newWeaponWeight * (p.weapons.length < 3 ? 1.4 : 0.8),
      });
    }
  }
  if (!ctx.newWeaponsOnly) {
    for (const pi of p.passives) {
      if (pi.level >= pi.def.maxLevel) continue;
      out.push({
        opt: {
          type: 'passiveUpgrade',
          id: pi.def.id,
          rarity: pi.def.rarity,
          level: pi.level,
          nextLevel: pi.level + 1,
          icon: pi.def.icon,
          deltas: passiveDelta(pi.def.id, pi.level),
        },
        weight: rw(pi.def.rarity) * (neededPassives.has(pi.def.id) ? b.upgrade.evolutionPassiveBias : 1),
      });
    }
    if (p.passives.length < GAME.passiveSlots) {
      for (const def of PASSIVES) {
        if (ownedPassiveIds.has(def.id) || ctx.banished.has(def.id)) continue;
        if (w.cfg.mode === 'hardcore' && def.stat === 'regen') continue;
        out.push({
          opt: {
            type: 'newPassive',
            id: def.id,
            rarity: def.rarity,
            level: 0,
            nextLevel: 1,
            icon: def.icon,
            deltas: passiveDelta(def.id, 0),
          },
          weight: rw(def.rarity) * (neededPassives.has(def.id) ? b.upgrade.evolutionPassiveBias * 1.3 : 0.7),
        });
      }
    }
  }
  return out;
}

function fallback(w: World): UpgradeOption[] {
  const opts: UpgradeOption[] = [];
  if (w.cfg.mode !== 'hardcore')
    opts.push({
      type: 'recovery',
      id: 'recovery',
      rarity: 'common',
      level: 0,
      nextLevel: 0,
      icon: '🍗',
      deltas: [],
    });
  opts.push({ type: 'gold', id: 'gold', rarity: 'common', level: 0, nextLevel: 0, icon: '💰', deltas: [] });
  return opts;
}

/** Picks up to 3 distinct options by weight (seeded). Never returns duplicates. */
export function rollOptions(
  w: World,
  ctx: UpgradeContext,
  rng: Rng,
  count = 3,
  exclude: string[] = [],
): UpgradeOption[] {
  const cands = candidateOptions(w, ctx).filter((c) => !exclude.includes(c.opt.id));
  const picked: UpgradeOption[] = [];
  const weights = cands.map((c) => c.weight);
  while (picked.length < count) {
    const i = rng.weightedIndex(weights);
    if (i < 0) break;
    picked.push(cands[i].opt);
    weights[i] = 0;
  }
  if (picked.length === 0 && ctx.newWeaponsOnly)
    return rollOptions(w, { ...ctx, newWeaponsOnly: false }, rng, count, exclude);
  if (picked.length < count) {
    for (const f of fallback(w)) {
      if (picked.length >= count) break;
      if (!exclude.includes(f.id)) picked.push(f);
    }
  }
  return picked;
}

/** Applies an option to the player. */
export function applyOption(w: World, opt: UpgradeOption): void {
  const p = w.player;
  switch (opt.type) {
    case 'newWeapon':
      addWeapon(w, opt.id, 1);
      break;
    case 'weaponUpgrade': {
      const wi = p.weapons.find((x) => x.def.id === opt.id);
      if (wi && wi.level < WEAPON_MAX_LEVEL) {
        wi.level++;
        refreshWeapon(wi, p.char, p.stats);
        w.bus.emit('WEAPON_UPGRADED', { id: wi.def.id, level: wi.level });
      }
      break;
    }
    case 'newPassive':
      if (!p.passives.some((x) => x.def.id === opt.id) && p.passives.length < GAME.passiveSlots) {
        p.passives.push({ def: PASSIVE_BY_ID[opt.id], level: 1 });
        recomputeStats(w);
      }
      break;
    case 'passiveUpgrade': {
      const pi = p.passives.find((x) => x.def.id === opt.id);
      if (pi && pi.level < pi.def.maxLevel) {
        pi.level++;
        recomputeStats(w);
      }
      break;
    }
    case 'recovery':
      healPlayer(w, p.maxHp * 0.3);
      break;
    case 'gold':
      w.stats.gold += 25;
      break;
  }
  w.stats.upgradesPicked.push(opt.id);
  emitFx(w, 'levelup', p.x, p.y, p.level);
  w.bus.emit('UPGRADE_SELECTED', { type: opt.type, id: opt.id });
}

export function addWeapon(w: World, id: string, level: number): boolean {
  const p = w.player;
  const def = WEAPON_BY_ID[id];
  if (!def || p.weapons.some((x) => x.def.id === id)) return false;
  const slot = p.weapons.length;
  const wi = {
    def,
    level: Math.min(level, WEAPON_MAX_LEVEL),
    slot,
    cd: 0.3,
    stats: def.base,
    angle: 0,
    damage: 0,
    kills: 0,
    acquiredAt: w.time,
    drones: [],
    burst: 0,
  };
  refreshWeapon(wi, p.char, p.stats);
  p.weapons.push(wi);
  w.stats.weaponsUsed.add(id);
  w.bus.emit('WEAPON_ACQUIRED', { id });
  return true;
}

export function recomputeStats(w: World): void {
  const p = w.player;
  const prevMax = p.maxHp;
  p.stats = computePlayerStats(p.char, p.passives, w.cfg.meta);
  p.maxHp = p.stats.maxHp;
  if (p.maxHp > prevMax) p.hp += p.maxHp - prevMax;
  p.hp = Math.min(p.hp, p.maxHp);
  for (const wi of p.weapons) refreshWeapon(wi, p.char, p.stats);
}
