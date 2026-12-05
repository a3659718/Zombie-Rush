import type { PassiveDef, PassiveStat } from '../types/game';

/** Passive abilities. perLevel is additive per level (fractions are percentages). */
export const PASSIVES: PassiveDef[] = [
  { id: 'might', stat: 'might', perLevel: 0.1, maxLevel: 5, rarity: 'common', icon: '💪' },
  { id: 'attackSpeed', stat: 'attackSpeed', perLevel: 0.08, maxLevel: 5, rarity: 'common', icon: '⏩' },
  { id: 'cooldown', stat: 'cooldown', perLevel: 0.06, maxLevel: 5, rarity: 'uncommon', icon: '⌛' },
  { id: 'crit', stat: 'crit', perLevel: 0.05, maxLevel: 5, rarity: 'uncommon', icon: '🎯' },
  { id: 'critDamage', stat: 'critDamage', perLevel: 0.25, maxLevel: 5, rarity: 'rare', icon: '💢' },
  { id: 'moveSpeed', stat: 'moveSpeed', perLevel: 0.08, maxLevel: 5, rarity: 'common', icon: '👟' },
  { id: 'maxHp', stat: 'maxHp', perLevel: 20, maxLevel: 5, rarity: 'common', icon: '❤️' },
  { id: 'regen', stat: 'regen', perLevel: 0.5, maxLevel: 5, rarity: 'uncommon', icon: '💚' },
  { id: 'armor', stat: 'armor', perLevel: 1, maxLevel: 5, rarity: 'uncommon', icon: '🦺' },
  { id: 'area', stat: 'area', perLevel: 0.1, maxLevel: 5, rarity: 'uncommon', icon: '⭕' },
  { id: 'projSpeed', stat: 'projSpeed', perLevel: 0.1, maxLevel: 5, rarity: 'common', icon: '💨' },
  { id: 'amount', stat: 'amount', perLevel: 1, maxLevel: 2, rarity: 'epic', icon: '➕' },
  { id: 'magnet', stat: 'magnet', perLevel: 0.3, maxLevel: 5, rarity: 'common', icon: '🧲' },
  { id: 'growth', stat: 'growth', perLevel: 0.08, maxLevel: 5, rarity: 'uncommon', icon: '📈' },
  { id: 'luck', stat: 'luck', perLevel: 0.1, maxLevel: 5, rarity: 'rare', icon: '🍀' },
  { id: 'duration', stat: 'duration', perLevel: 0.1, maxLevel: 5, rarity: 'uncommon', icon: '⏳' },
  { id: 'energy', stat: 'energy', perLevel: 0.12, maxLevel: 5, rarity: 'rare', icon: '🔋' },
  { id: 'mechanical', stat: 'mechanical', perLevel: 0.12, maxLevel: 5, rarity: 'rare', icon: '⚙️' },
];

export const PASSIVE_BY_ID: Record<string, PassiveDef> = Object.fromEntries(PASSIVES.map((p) => [p.id, p]));

/**
 * Hard caps that keep stacked bonuses sane: no negative cooldowns, no infinite
 * attack speed, crit chance capped.
 */
export const STAT_CAPS = {
  minCooldownMult: 0.4,
  minWeaponCooldown: 0.06,
  maxCrit: 0.75,
  maxArea: 2.2,
  maxMoveSpeed: 1.6,
  maxArmor: 12,
  maxProjectiles: 12,
  minSkillCooldownMult: 0.45,
} as const satisfies Record<string, number>;

export type { PassiveStat };
