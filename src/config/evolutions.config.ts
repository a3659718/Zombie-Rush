import type { EvolutionRecipe } from '../types/game';

/**
 * Evolution recipes. Requirement: base weapon at max level + passive owned,
 * then open an Evolution Chest (dropped by elites, mini boss and bosses).
 * Passive mapping from design doc: Rapid Fire / Attack Speed -> attackSpeed,
 * Ammo Expansion -> amount, Critical Power -> critDamage, Defense Armor -> armor.
 */
export const EVOLUTIONS: EvolutionRecipe[] = [
  { id: 'evo_gatling', weapon: 'pistol', passive: 'attackSpeed', result: 'gatlingStorm' },
  { id: 'evo_thunderCannon', weapon: 'shotgun', passive: 'amount', result: 'thunderCannon' },
  { id: 'evo_cyclone', weapon: 'boomerang', passive: 'projSpeed', result: 'cycloneBlades' },
  { id: 'evo_chainStorm', weapon: 'lightning', passive: 'energy', result: 'chainThunderstorm' },
  { id: 'evo_inferno', weapon: 'fireball', passive: 'area', result: 'infernoVortex' },
  { id: 'evo_absoluteZero', weapon: 'frostAura', passive: 'cooldown', result: 'absoluteZero' },
  { id: 'evo_droneLegion', weapon: 'combatDrone', passive: 'mechanical', result: 'droneLegion' },
  { id: 'evo_reflective', weapon: 'energyShield', passive: 'armor', result: 'reflectiveBarrier' },
  { id: 'evo_solar', weapon: 'laserBeam', passive: 'energy', result: 'solarBeam' },
  { id: 'evo_apocalypse', weapon: 'meteor', passive: 'critDamage', result: 'apocalypseRain' },
  { id: 'evo_infinite', weapon: 'spinBlade', passive: 'attackSpeed', result: 'infiniteBlades' },
  { id: 'evo_hurricane', weapon: 'tornado', passive: 'duration', result: 'hurricane' },
  { id: 'evo_shadowStorm', weapon: 'shuriken', passive: 'attackSpeed', result: 'shadowStorm' },
  { id: 'evo_singularity', weapon: 'plasmaOrb', passive: 'maxHp', result: 'singularityCore' },
  { id: 'evo_tesla', weapon: 'electricField', passive: 'magnet', result: 'teslaStorm' },
  { id: 'evo_fortress', weapon: 'autoTurret', passive: 'might', result: 'fortressBattery' },
];

export const EVOLUTION_BY_WEAPON: Record<string, EvolutionRecipe> = Object.fromEntries(
  EVOLUTIONS.map((e) => [e.weapon, e]),
);
