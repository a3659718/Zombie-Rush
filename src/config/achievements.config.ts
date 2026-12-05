import type { MatchResult } from '../types/game';

export interface LifetimeStats {
  matches: number;
  kills: number;
  victories: number;
  survivalClears: number;
  bossKills: number;
  bossesDefeated: string[];
  weaponsSeen: string[];
  evolutionsSeen: string[];
  droneKills: number;
  bestTime: number;
  totalPlayTime: number;
}

export interface AchievementDef {
  id: string;
  icon: string;
  reward: number; // coins
  /** progress fraction 0..1 given lifetime stats (after update) and optional match */
  progress: (s: LifetimeStats, m?: MatchResult) => number;
}

const cleared = (m?: MatchResult) => !!m && (m.outcome === 'victory' || m.outcome === 'survival');

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'firstSurvivor',
    icon: '🏅',
    reward: 100,
    progress: (s) => Math.min(1, s.victories + s.survivalClears),
  },
  { id: 'zombieSlayer', icon: '🧟', reward: 200, progress: (s) => Math.min(1, s.kills / 1000) },
  { id: 'zombieExterminator', icon: '☠️', reward: 500, progress: (s) => Math.min(1, s.kills / 10000) },
  {
    id: 'untouchable',
    icon: '😇',
    reward: 400,
    progress: (_s, m) => (cleared(m) && m!.damageTaken === 0 ? 1 : 0),
  },
  {
    id: 'lastSecondHero',
    icon: '🫀',
    reward: 250,
    progress: (_s, m) => (cleared(m) && m!.endHpFraction <= 0.15 ? 1 : 0),
  },
  { id: 'evolutionFirst', icon: '🧬', reward: 150, progress: (s) => Math.min(1, s.evolutionsSeen.length) },
  {
    id: 'evolutionMaster',
    icon: '🧪',
    reward: 400,
    progress: (_s, m) => Math.min(1, (m?.evolutions.length ?? 0) / 3),
  },
  { id: 'droneCommander', icon: '🛸', reward: 250, progress: (s) => Math.min(1, s.droneKills / 1500) },
  {
    id: 'fireLord',
    icon: '🔥',
    reward: 250,
    progress: (_s, m) =>
      cleared(m) &&
      m!.weaponsUsed.every((w) =>
        ['fireball', 'meteor', 'infernoVortex', 'apocalypseRain', 'solarBeam'].includes(w),
      )
        ? 1
        : 0,
  },
  {
    id: 'frostKing',
    icon: '🧊',
    reward: 250,
    progress: (_s, m) =>
      cleared(m) &&
      m!.weaponsUsed.some((w) => w === 'frostAura' || w === 'absoluteZero') &&
      m!.outcome === 'victory'
        ? 1
        : 0,
  },
  { id: 'bossHunter', icon: '🏹', reward: 800, progress: (s) => Math.min(1, s.bossesDefeated.length / 6) },
  {
    id: 'weaponCollector',
    icon: '🗃️',
    reward: 500,
    progress: (s) => Math.min(1, s.weaponsSeen.filter((w) => !w.includes(':')).length / 16),
  },
  {
    id: 'minimalist',
    icon: '🎯',
    reward: 300,
    progress: (_s, m) => (cleared(m) && m!.weaponsUsed.length === 1 ? 1 : 0),
  },
  { id: 'perfectVictory', icon: '👑', reward: 300, progress: (_s, m) => (m?.outcome === 'victory' ? 1 : 0) },
];

export const EMPTY_LIFETIME: LifetimeStats = {
  matches: 0,
  kills: 0,
  victories: 0,
  survivalClears: 0,
  bossKills: 0,
  bossesDefeated: [],
  weaponsSeen: [],
  evolutionsSeen: [],
  droneKills: 0,
  bestTime: 0,
  totalPlayTime: 0,
};
