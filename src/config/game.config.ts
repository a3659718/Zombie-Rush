import type { GameModeId, MetaBonuses } from '../types/game';

export const GAME = {
  version: '0.2.0',
  fixedDt: 1 / 60,
  maxCatchUpSteps: 5,
  weaponSlots: 6,
  passiveSlots: 6,
  /** Visible world area target (px^2) - keeps difficulty equal across aspect ratios */
  viewArea: 900 * 680,
  minAspect: 9 / 20,
  maxAspect: 20 / 9,
  countdown: 3,
} as const;

export interface ModeDef {
  id: GameModeId;
  timed: boolean;
  /** permanent upgrades allowed */
  allowMeta: boolean;
  unlock: { type: 'default' | 'achievement'; achievement?: string };
}

export const MODES: ModeDef[] = [
  { id: 'classic', timed: true, allowMeta: true, unlock: { type: 'default' } },
  { id: 'daily', timed: true, allowMeta: false, unlock: { type: 'default' } },
  {
    id: 'endless',
    timed: false,
    allowMeta: true,
    unlock: { type: 'achievement', achievement: 'firstSurvivor' },
  },
  {
    id: 'bossRush',
    timed: false,
    allowMeta: true,
    unlock: { type: 'achievement', achievement: 'firstSurvivor' },
  },
  { id: 'oneWeapon', timed: true, allowMeta: true, unlock: { type: 'default' } },
  {
    id: 'hardcore',
    timed: true,
    allowMeta: false,
    unlock: { type: 'achievement', achievement: 'firstSurvivor' },
  },
];

/** Permanent upgrades bought with local coins. Deliberately small, capped. */
export interface MetaUpgradeDef {
  id: keyof MetaBonuses;
  icon: string;
  maxLevel: number;
  perLevel: number;
  cost: (level: number) => number;
}

export const META_UPGRADES: MetaUpgradeDef[] = [
  { id: 'maxHp', icon: '❤️', maxLevel: 5, perLevel: 6, cost: (l) => 80 + l * 60 },
  { id: 'pickup', icon: '🧲', maxLevel: 5, perLevel: 0.06, cost: (l) => 60 + l * 50 },
  { id: 'rerolls', icon: '🎲', maxLevel: 3, perLevel: 1, cost: (l) => 150 + l * 120 },
  { id: 'startGold', icon: '🪙', maxLevel: 5, perLevel: 10, cost: (l) => 40 + l * 40 },
  { id: 'extraChoice', icon: '🎁', maxLevel: 1, perLevel: 1, cost: () => 400 },
];

export const NO_META: MetaBonuses = { maxHp: 0, pickup: 0, rerolls: 0, startGold: 0, extraChoice: 0 };

export function accountLevelFromXp(xp: number): number {
  // level n requires 100 * n * (n - 1) / 2 cumulative xp... gentle curve
  let lvl = 1;
  while (xp >= (120 * (lvl * (lvl + 1))) / 2) lvl++;
  return lvl;
}

export function accountXpForLevel(level: number): number {
  return (120 * ((level - 1) * level)) / 2;
}
