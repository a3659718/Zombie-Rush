import type { HazardKind, StatusEffects } from '../../types/game';
import { segDist2 } from '../core/math';
import { emitFx, SLOT_ENV, type Hazard, type WeaponInstance, type World } from '../session/world';
import { damageEnemy, damagePlayer, enemiesInRadius } from './combat';

export interface HazardSpec {
  kind: HazardKind;
  owner: 'enemy' | 'player' | 'neutral';
  x: number;
  y: number;
  r: number;
  delay: number;
  life: number;
  damage: number;
  source: string;
  once?: boolean;
  line?: { x2: number; y2: number };
  weapon?: WeaponInstance | null;
  status?: StatusEffects;
  knockback?: number;
  slow?: number;
}

export function spawnHazard(w: World, s: HazardSpec): Hazard | null {
  const h = w.hazards.acquire();
  if (!h) return null;
  h.kind = s.kind;
  h.owner = s.owner;
  h.x = s.x;
  h.y = s.y;
  h.r = s.r;
  h.line = !!s.line;
  h.x2 = s.line?.x2 ?? s.x;
  h.y2 = s.line?.y2 ?? s.y;
  h.delay = h.totalDelay = s.delay;
  h.life = s.life;
  h.damage = s.damage;
  h.tickT = 0;
  h.once = !!s.once;
  h.fired = false;
  h.weapon = s.weapon ?? null;
  h.status = s.status;
  h.knockback = s.knockback ?? 0;
  h.source = s.source;
  h.slow = s.slow ?? 1;
  return h;
}

function inside(h: Hazard, x: number, y: number, r: number): boolean {
  if (h.line) return segDist2(x, y, h.x, h.y, h.x2, h.y2) < (h.r + r) ** 2;
  return (x - h.x) ** 2 + (y - h.y) ** 2 < (h.r + r) ** 2;
}

export function updateHazards(w: World, dt: number): void {
  const p = w.player;
  const items = w.enemies.items;
  for (const h of w.hazards.items) {
    if (!h.active) continue;
    if (h.delay > 0) {
      h.delay -= dt;
      if (h.delay > 0) continue;
      if (h.kind === 'meteor' || h.kind === 'explosion')
        emitFx(w, 'explosion', h.x, h.y, h.r, h.owner === 'player' ? '#ff6b35' : '#f94144');
      if (h.kind === 'laser') emitFx(w, 'beam', h.x, h.y, h.r, '#ff006e', h.x2, h.y2);
    }
    h.life -= dt;
    if (h.life <= 0 && (!h.once || h.fired)) {
      w.hazards.release(h);
      continue;
    }
    h.tickT -= dt;
    const shouldTick = h.once ? !h.fired : h.tickT <= 0;
    if (!shouldTick) {
      if (h.slow < 1 && h.owner !== 'player' && inside(h, p.x, p.y, p.r)) p.slowT = 0.2;
      continue;
    }
    h.fired = true;
    h.tickT = 0.5;
    if (h.owner !== 'player') {
      if (inside(h, p.x, p.y, p.r * 0.7)) {
        if (h.damage > 0) damagePlayer(w, h.damage, h.source, h.once);
        if (h.slow < 1) p.slowT = 0.4;
      }
    }
    if (h.owner !== 'enemy') {
      // player meteors / neutral meteor showers damage enemies
      const reach = h.line ? Math.hypot(h.x2 - h.x, h.y2 - h.y) / 2 + h.r : h.r;
      const cx = h.line ? (h.x + h.x2) / 2 : h.x;
      const cy = h.line ? (h.y + h.y2) / 2 : h.y;
      const n = enemiesInRadius(w, cx, cy, reach, w.queryBuf2);
      for (let i = 0; i < n; i++) {
        const e = items[w.queryBuf2[i]];
        if (!inside(h, e.x, e.y, e.r)) continue;
        if (!h.once) {
          if (w.time - e.hitT[SLOT_ENV] < 0.45) continue;
          e.hitT[SLOT_ENV] = w.time;
        }
        const crit = h.weapon ? h.weapon.stats.crit : 0;
        damageEnemy(
          w,
          e,
          h.owner === 'neutral' ? h.damage * 2 : h.damage,
          h.weapon,
          crit,
          h.x,
          h.y,
          h.knockback,
          h.status,
          h.source,
        );
      }
    }
    if (h.once) h.life = Math.min(h.life, 0.25);
  }
}
