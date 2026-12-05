import type { PlayerInput } from '../input/PlayerInput';
import type { GameSession } from '../session/GameSession';
import type { UpgradeOption } from '../systems/upgrades';

/**
 * Rule-based automatic player for headless balance simulation and tests.
 * Kites away from nearby threats, drifts toward XP gems, uses its skill on cooldown.
 * It is intentionally simple: it does not replace human playtesting.
 */
export class AutoPlayer {
  private input: PlayerInput = { moveX: 0, moveY: 0, skill: false };
  constructor(
    private readonly skill = 0.8, // 0..1: how well it dodges
    private readonly preferWeapon?: string,
  ) {}

  decide(s: GameSession): PlayerInput {
    const w = s.world;
    const p = w.player;
    let fx = 0;
    let fy = 0;
    // repulsion from close enemies, engagement with far ones (circle-strafing)
    let nearest = Infinity;
    let nx = 0;
    let ny = 0;
    for (const e of w.enemies.items) {
      if (!e.active) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearest) {
        nearest = d2;
        nx = -dx;
        ny = -dy;
      }
      if (e.boss) {
        const d = Math.sqrt(d2) || 1;
        const want = 300;
        const k = d < want - 60 ? 2.5 : d > want + 80 ? -1 : 0;
        fx += (dx / d) * k;
        fy += (dy / d) * k;
        continue;
      }
      const reach = 130;
      if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) || 1;
      const k = (1 / (d * d)) * 2500;
      fx += (dx / d) * k;
      fy += (dy / d) * k;
    }
    // circle-strafe: rotate the escape vector a bit
    const tx = -fy * 0.6;
    const ty = fx * 0.6;
    fx += tx;
    fy += ty;
    if (nearest > 220 * 220 && nearest < Infinity) {
      const d = Math.sqrt(nearest);
      fx += (nx / d) * 0.7;
      fy += (ny / d) * 0.7;
    }
    for (const b of w.enemyProjectiles.items) {
      if (!b.active) continue;
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 120 * 120) continue;
      const d = Math.sqrt(d2) || 1;
      fx += (dx / d) * (1200 / d) * this.skill;
      fy += (dy / d) * (1200 / d) * this.skill;
    }
    for (const h of w.hazards.items) {
      if (!h.active || h.owner === 'player') continue;
      const dx = p.x - (h.line ? (h.x + h.x2) / 2 : h.x);
      const dy = p.y - (h.line ? (h.y + h.y2) / 2 : h.y);
      const d = Math.hypot(dx, dy) || 1;
      if (d > h.r + 60 && !h.line) continue;
      if (h.line) continue;
      fx += (dx / d) * 3 * this.skill;
      fy += (dy / d) * 3 * this.skill;
    }
    // attraction toward nearest valuable pickup
    let best = Infinity;
    let gx = 0;
    let gy = 0;
    for (const it of w.pickups.items) {
      if (!it.active) continue;
      const d2 = (it.x - p.x) ** 2 + (it.y - p.y) ** 2;
      const v = it.kind === 'chest' || it.kind === 'heal' ? d2 * 0.3 : d2;
      if (v < best) {
        best = v;
        gx = it.x - p.x;
        gy = it.y - p.y;
      }
    }
    const gd = Math.hypot(gx, gy);
    if (gd > 0) {
      fx += (gx / gd) * 0.6;
      fy += (gy / gd) * 0.6;
    }
    // keep away from walls
    const lim = w.map.size - 250;
    if (p.x > lim) fx -= 1;
    if (p.x < -lim) fx += 1;
    if (p.y > lim) fy -= 1;
    if (p.y < -lim) fy += 1;
    const len = Math.hypot(fx, fy);
    this.input.moveX = len > 0.05 ? fx / len : 0;
    this.input.moveY = len > 0.05 ? fy / len : 0;
    this.input.skill = p.skillCd <= 0 && w.enemies.active > 15;
    return this.input;
  }

  choose(opts: UpgradeOption[], s: GameSession): number {
    let bestI = 0;
    let bestScore = -Infinity;
    opts.forEach((o, i) => {
      let score = 0;
      if (o.type === 'weaponUpgrade') score = 6 + (o.evolutionReady ? 5 : 0);
      if (o.type === 'newWeapon') score = s.world.player.weapons.length < 4 ? 7 : 3;
      if (o.type === 'newPassive') score = 3;
      if (o.type === 'passiveUpgrade') score = 4;
      if (o.id === this.preferWeapon) score += 10;
      // prefer passives that complete an evolution recipe
      if (
        (o.type === 'newPassive' || o.type === 'passiveUpgrade') &&
        s.world.player.weapons.some((w) => w.def.id && o.id === evoPassive(w.def.id))
      )
        score += 3;
      if (score > bestScore) {
        bestScore = score;
        bestI = i;
      }
    });
    return bestI;
  }
}

import { EVOLUTION_BY_WEAPON } from '../../config/evolutions.config';
function evoPassive(weaponId: string): string | undefined {
  return EVOLUTION_BY_WEAPON[weaponId]?.passive;
}
