import { EVOLUTION_BY_WEAPON } from '../../config/evolutions.config';
import { WEAPON_BY_ID, WEAPON_MAX_LEVEL } from '../../config/weapons.config';
import type { EvolutionRecipe } from '../../types/game';
import { emitFx, type Player, type WeaponInstance, type World } from '../session/world';
import { refreshWeapon } from './stats';

export interface EvolutionStatus {
  recipe: EvolutionRecipe;
  weaponReady: boolean;
  passiveReady: boolean;
}

/** Status of the evolution recipe for an owned weapon (null if it has none or is already evolved). */
export function evolutionStatus(p: Player, wi: WeaponInstance): EvolutionStatus | null {
  if (wi.def.evolved) return null;
  const recipe = EVOLUTION_BY_WEAPON[wi.def.id];
  if (!recipe) return null;
  return {
    recipe,
    weaponReady: wi.level >= (recipe.weaponLevel ?? WEAPON_MAX_LEVEL),
    passiveReady: p.passives.some((x) => x.def.id === recipe.passive),
  };
}

export function eligibleEvolutions(p: Player): WeaponInstance[] {
  return p.weapons.filter((wi) => {
    const s = evolutionStatus(p, wi);
    return !!s && s.weaponReady && s.passiveReady;
  });
}

/** Replaces the weapon in-place in its slot. Returns false if not eligible (idempotent). */
export function evolveWeapon(w: World, wi: WeaponInstance): boolean {
  const p = w.player;
  const s = evolutionStatus(p, wi);
  if (!s || !s.weaponReady || !s.passiveReady) return false;
  const result = WEAPON_BY_ID[s.recipe.result];
  if (!result) return false;
  const from = wi.def.id;
  // keep stats of the retired form for the result screen
  w.stats.retiredWeapons.push({ id: from, damage: wi.damage, kills: wi.kills, acquiredAt: wi.acquiredAt });
  wi.def = result;
  wi.level = WEAPON_MAX_LEVEL;
  wi.damage = 0;
  wi.kills = 0;
  wi.cd = 0;
  wi.drones = [];
  wi.acquiredAt = w.time;
  refreshWeapon(wi, p.char, p.stats);
  if (!w.stats.evolutions.includes(result.id)) w.stats.evolutions.push(result.id);
  w.stats.weaponsUsed.add(result.id);
  emitFx(w, 'evolve', p.x, p.y, 0, result.color);
  w.bus.emit('WEAPON_EVOLVED', { from, to: result.id });
  return true;
}

/** Evolution chest: evolves the first eligible weapon; otherwise grants a level-up + gold. */
export function openChest(w: World): void {
  const eligible = eligibleEvolutions(w.player);
  if (eligible.length > 0) {
    evolveWeapon(w, eligible[0]);
    return;
  }
  w.pendingLevelUps++;
  w.stats.gold += 10;
}
