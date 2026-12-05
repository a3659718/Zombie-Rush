import type { CharacterDef, MetaBonuses, WeaponDef, WeaponStats } from '../../types/game';
import { STAT_CAPS } from '../../config/passives.config';
import { WEAPON_MAX_LEVEL } from '../../config/weapons.config';
import type { PassiveInstance, PlayerStats, WeaponInstance } from '../session/world';
import { clamp } from '../core/math';

export function computePlayerStats(
  char: CharacterDef,
  passives: PassiveInstance[],
  meta: MetaBonuses,
): PlayerStats {
  const s: PlayerStats = {
    might: char.attackMod,
    cdMult: char.cooldownMod ?? 1,
    crit: char.critChance,
    critDamage: 1.5,
    moveSpeed: 1,
    maxHp: char.baseHp + meta.maxHp,
    regen: 0,
    armor: char.defenseMod,
    area: 1,
    projSpeed: 1,
    amount: 0,
    magnet: char.pickupRadius * (1 + meta.pickup),
    growth: 1,
    luck: 1,
    duration: 1,
    energy: 1,
    mechanical: 1,
    skillCdMult: 1,
  };
  let atkSpeed = 0;
  let cdr = 0;
  let magnetBonus = 0;
  for (const p of passives) {
    const v = p.def.perLevel * p.level;
    switch (p.def.stat) {
      case 'might':
        s.might *= 1 + v;
        break;
      case 'attackSpeed':
        atkSpeed += v;
        break;
      case 'cooldown':
        cdr += v;
        break;
      case 'crit':
        s.crit += v;
        break;
      case 'critDamage':
        s.critDamage += v;
        break;
      case 'moveSpeed':
        s.moveSpeed += v;
        break;
      case 'maxHp':
        s.maxHp += v;
        break;
      case 'regen':
        s.regen += v;
        break;
      case 'armor':
        s.armor += v;
        break;
      case 'area':
        s.area += v;
        break;
      case 'projSpeed':
        s.projSpeed += v;
        break;
      case 'amount':
        s.amount += v;
        break;
      case 'magnet':
        magnetBonus += v;
        break;
      case 'growth':
        s.growth += v;
        break;
      case 'luck':
        s.luck += v;
        break;
      case 'duration':
        s.duration += v;
        break;
      case 'energy':
        s.energy += v;
        break;
      case 'mechanical':
        s.mechanical += v;
        break;
    }
  }
  s.cdMult = Math.max(STAT_CAPS.minCooldownMult, s.cdMult * (1 - atkSpeed) * (1 - cdr));
  s.skillCdMult = Math.max(STAT_CAPS.minSkillCooldownMult, 1 - cdr * 1.5);
  s.crit = clamp(s.crit, 0, STAT_CAPS.maxCrit);
  s.area = Math.min(STAT_CAPS.maxArea, s.area);
  s.moveSpeed = Math.min(STAT_CAPS.maxMoveSpeed, s.moveSpeed);
  s.armor = Math.min(STAT_CAPS.maxArmor, s.armor);
  s.magnet *= 1 + magnetBonus;
  return s;
}

/** Raw level-scaled stats for a weapon def (no player modifiers). */
export function weaponLevelStats(def: WeaponDef, level: number): WeaponStats {
  const s: WeaponStats = { ...def.base };
  const lv = Math.min(level, WEAPON_MAX_LEVEL);
  for (let i = 0; i < lv - 1 && i < def.levels.length; i++) {
    const d = def.levels[i];
    for (const k in d) {
      const key = k as keyof WeaponStats;
      s[key] = (s[key] ?? 0) + (d[key] ?? 0);
    }
  }
  return s;
}

const COUNT_KINDS = new Set([
  'projectile',
  'spread',
  'boomerang',
  'orbit',
  'strike',
  'beam',
  'meteor',
  'tornado',
  'drone',
  'turret',
]);

/** Effective stats after character + passive modifiers, with caps applied. */
export function effectiveWeaponStats(
  def: WeaponDef,
  level: number,
  char: CharacterDef,
  ps: PlayerStats,
): WeaponStats {
  const s = weaponLevelStats(def, level);
  let dmgMult = ps.might;
  for (const tag of def.tags) {
    dmgMult *= 1 + (char.tagBonus?.[tag] ?? 0);
    if (tag === 'energy') dmgMult *= ps.energy;
    if (tag === 'mechanical') dmgMult *= ps.mechanical;
  }
  s.damage = s.damage * dmgMult;
  // aura/orbit "cooldown" is a hit interval; still benefits from attack speed but less
  const cdScale = def.kind === 'orbit' || def.kind === 'aura' ? Math.sqrt(ps.cdMult) : ps.cdMult;
  s.cooldown = Math.max(STAT_CAPS.minWeaponCooldown, s.cooldown * cdScale);
  s.area = s.area * ps.area;
  if (def.kind === 'orbit') s.speed = s.speed * (0.5 + ps.projSpeed * 0.5);
  else s.speed = s.speed * ps.projSpeed;
  if (COUNT_KINDS.has(def.kind)) s.count = Math.min(STAT_CAPS.maxProjectiles, s.count + ps.amount);
  s.duration = s.duration * (def.kind === 'meteor' ? 1 : ps.duration);
  s.crit = Math.min(STAT_CAPS.maxCrit, s.crit + ps.crit);
  return s;
}

export function refreshWeapon(w: WeaponInstance, char: CharacterDef, ps: PlayerStats): void {
  w.stats = effectiveWeaponStats(w.def, w.level, char, ps);
}
