import type { DifficultyId, Rarity, StageConfig } from '../types/game';

/**
 * Central balance numbers. The Game Balance Lab can export/import a JSON override of this
 * object; sessions always receive an explicit Balance instance (deterministic + testable).
 */
export interface Balance {
  matchLength: number;
  miniBossAt: number;
  bossAt: number;
  miniBossHpMult: number;
  spawnRadius: number;
  maxGems: number;
  maxEnemyProjectiles: number;
  player: { iframes: number; resumeGrace: number; levelUpGrace: number };
  xp: { base: number; linear: number; quad: number };
  enemyScaling: { hpPerSec: number; hpPerSec2: number; dmgPerSec: number; speedPerSec: number };
  elite: { hpMult: number; xpMult: number; dmgMult: number; radiusMult: number };
  stages: StageConfig[];
  difficulty: Record<DifficultyId, { hp: number; damage: number; spawn: number; reward: number }>;
  drops: { healChance: number; magnetChance: number; goldMult: number; healAmount: number };
  rarityWeights: Record<Rarity, number>;
  upgrade: {
    evolutionPassiveBias: number;
    ownedWeaponBias: number;
    newWeaponWeight: number;
    rerolls: number;
    skips: number;
    banishes: number;
  };
  endless: { bossEvery: number; budgetGrowth: number };
  bossRush: { count: number; firstAt: number };
}

export const DEFAULT_BALANCE: Balance = {
  matchLength: 180,
  miniBossAt: 75,
  bossAt: 150,
  miniBossHpMult: 0.32,
  spawnRadius: 680,
  maxGems: 350,
  maxEnemyProjectiles: 220,
  player: { iframes: 0.12, resumeGrace: 1.5, levelUpGrace: 0.35 },
  xp: { base: 4, linear: 4.2, quad: 0.09 },
  enemyScaling: { hpPerSec: 0.008, hpPerSec2: 0.00003, dmgPerSec: 1 / 320, speedPerSec: 0.0012 },
  elite: { hpMult: 7, xpMult: 6, dmgMult: 1.3, radiusMult: 1.35 },
  stages: [
    { start: 0, budgetPerSec: 1.7, maxActive: 45, table: { walker: 1 }, eliteChance: 0 },
    {
      start: 30,
      budgetPerSec: 3.1,
      maxActive: 90,
      table: { walker: 3, runner: 1.2, crawler: 1 },
      eliteChance: 0,
    },
    {
      start: 60,
      budgetPerSec: 4.8,
      maxActive: 140,
      table: { walker: 3, runner: 1.5, crawler: 1, tank: 0.6, spitter: 0.8, shieldZombie: 0.5 },
      eliteChance: 0.012,
    },
    {
      start: 90,
      budgetPerSec: 6.8,
      maxActive: 190,
      horde: true,
      table: {
        walker: 3,
        runner: 2,
        crawler: 1.2,
        tank: 0.8,
        spitter: 0.8,
        shieldZombie: 0.7,
        exploder: 0.9,
        toxicZombie: 0.6,
        iceZombie: 0.6,
      },
      eliteChance: 0.015,
    },
    {
      start: 120,
      budgetPerSec: 9,
      maxActive: 240,
      horde: true,
      table: {
        walker: 2.5,
        runner: 2.2,
        crawler: 1.2,
        tank: 1,
        spitter: 1,
        shieldZombie: 0.8,
        exploder: 1,
        toxicZombie: 0.7,
        iceZombie: 0.7,
        summoner: 0.35,
        mutant: 0.6,
      },
      eliteChance: 0.02,
    },
    {
      start: 150,
      budgetPerSec: 6,
      maxActive: 150,
      table: { walker: 3, runner: 2, crawler: 1.5, tank: 0.6, spitter: 0.6, exploder: 0.8 },
      eliteChance: 0.008,
    },
  ],
  difficulty: {
    easy: { hp: 0.75, damage: 0.65, spawn: 0.85, reward: 0.8 },
    normal: { hp: 1, damage: 1, spawn: 1, reward: 1 },
    hard: { hp: 1.35, damage: 1.35, spawn: 1.15, reward: 1.5 },
  },
  drops: { healChance: 0.004, magnetChance: 0.0025, goldMult: 1, healAmount: 30 },
  rarityWeights: { common: 100, uncommon: 70, rare: 42, epic: 22, legendary: 10 },
  upgrade: {
    evolutionPassiveBias: 2.2,
    ownedWeaponBias: 1.6,
    newWeaponWeight: 1,
    rerolls: 2,
    skips: 2,
    banishes: 1,
  },
  endless: { bossEvery: 120, budgetGrowth: 0.06 },
  bossRush: { count: 3, firstAt: 4 },
};

export function cloneBalance(b: Balance = DEFAULT_BALANCE): Balance {
  return JSON.parse(JSON.stringify(b)) as Balance;
}

/** XP needed to go from `level` to `level+1`. */
export function xpToNext(b: Balance, level: number): number {
  const l = level - 1;
  return Math.round(b.xp.base + b.xp.linear * l + b.xp.quad * l * l);
}

export function enemyHpMult(b: Balance, t: number): number {
  return 1 + b.enemyScaling.hpPerSec * t + b.enemyScaling.hpPerSec2 * t * t;
}

export function enemyDmgMult(b: Balance, t: number): number {
  return 1 + b.enemyScaling.dmgPerSec * t;
}

/** Validates the structural shape of an imported balance JSON (Balance Lab import). */
export function isBalance(v: unknown): v is Balance {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  const nums = ['matchLength', 'miniBossAt', 'bossAt', 'spawnRadius', 'maxGems'];
  if (
    !nums.every((k) => typeof o[k] === 'number' && Number.isFinite(o[k] as number) && (o[k] as number) >= 0)
  )
    return false;
  if (!Array.isArray(o.stages) || o.stages.length === 0) return false;
  for (const s of o.stages as unknown[]) {
    const st = s as Record<string, unknown>;
    if (
      typeof st.start !== 'number' ||
      typeof st.budgetPerSec !== 'number' ||
      typeof st.maxActive !== 'number'
    )
      return false;
    if (!st.table || typeof st.table !== 'object') return false;
  }
  for (const k of [
    'player',
    'xp',
    'enemyScaling',
    'elite',
    'difficulty',
    'drops',
    'rarityWeights',
    'upgrade',
    'endless',
    'bossRush',
  ]) {
    if (!o[k] || typeof o[k] !== 'object') return false;
  }
  return true;
}
