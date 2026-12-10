import { xpToNext } from '../../config/balance.config';
import { emitFx, type Enemy, type Pickup, type PickupKind, type World } from '../session/world';
import { healPlayer } from './combat';
import { openChest } from './evolution';

export function spawnPickup(w: World, kind: PickupKind, x: number, y: number, value: number): Pickup | null {
  if (kind === 'gem') {
    // cap live gems: merge into an existing one instead of allocating more
    let gems = 0;
    let merge: Pickup | null = null;
    for (const it of w.pickups.items) {
      if (it.active && it.kind === 'gem') {
        gems++;
        if (!merge || it.t > merge.t) merge = it;
      }
    }
    if (gems >= w.balance.maxGems && merge) {
      merge.value += value;
      return merge;
    }
  }
  const p = w.pickups.acquire() ?? reclaimPickup(w);
  if (!p) return null;
  p.kind = kind;
  p.x = x;
  p.y = y;
  p.value = value;
  p.pulled = false;
  p.vx = 0;
  p.vy = 0;
  p.t = 0;
  w.bus.emit('LOOT_DROPPED', { kind });
  return p;
}

/** Kinds that may be removed (oldest first) when the pool is full, so XP gems and chests never vanish. */
const RECLAIMABLE: PickupKind[] = ['gold', 'heal', 'magnet'];

/**
 * Pool exhausted (long endless runs leave hundreds of uncollected coins): recycle the oldest
 * coin / heal / magnet that is not being pulled toward the player. Never recycles gems, chests or
 * supply drops.
 */
function reclaimPickup(w: World): Pickup | null {
  let victim: Pickup | null = null;
  for (const kind of RECLAIMABLE) {
    for (const it of w.pickups.items)
      if (it.active && it.kind === kind && !it.pulled && (!victim || it.t > victim.t)) victim = it;
    if (victim) break;
  }
  if (!victim) return null;
  w.pickups.release(victim);
  return w.pickups.acquire();
}

export function dropLoot(w: World, e: Enemy): void {
  if (w.cfg.benchmark) return;
  const def = e.def;
  let xp = def.xp;
  if (e.elite) xp *= w.balance.elite.xpMult;
  if (e.boss) xp = e.boss.mini ? 40 : 120;
  spawnPickup(w, 'gem', e.x, e.y, xp);
  const luck = w.player.stats.luck;
  // Gold Rush / Blood Moon multiply the coin VALUE on pickup (collect); not the drop chance too
  if (w.rng.next() < def.goldChance * luck) {
    spawnPickup(w, 'gold', e.x + w.rng.range(-8, 8), e.y + w.rng.range(-8, 8), e.elite ? 10 : 1);
  }
  const noHeal = w.cfg.mode === 'hardcore';
  if (!noHeal && w.rng.next() < w.balance.drops.healChance * luck)
    spawnPickup(w, 'heal', e.x, e.y, w.balance.drops.healAmount);
  if (w.rng.next() < w.balance.drops.magnetChance * luck) spawnPickup(w, 'magnet', e.x, e.y, 0);
  if (e.elite || e.boss) spawnPickup(w, 'chest', e.x + 10, e.y, 1);
}

export function addXp(w: World, amount: number): void {
  const p = w.player;
  const gained = amount * p.stats.growth * w.mods.xp;
  p.xp += gained;
  w.stats.xpCollected += gained;
  w.xpThisTick += gained;
  // level-up queue: several levels from one big pickup are all queued
  let guard = 0;
  while (p.xp >= p.xpNext && guard++ < 50) {
    p.xp -= p.xpNext;
    p.level++;
    p.xpNext = xpToNext(w.balance, p.level);
    w.pendingLevelUps++;
    emitFx(w, 'levelup', p.x, p.y, p.level);
  }
}

function collect(w: World, it: Pickup): void {
  const p = w.player;
  switch (it.kind) {
    case 'gem':
      addXp(w, it.value);
      break;
    case 'gold':
      w.stats.gold += it.value * w.mods.gold;
      break;
    case 'heal':
      healPlayer(w, it.value);
      break;
    case 'magnet':
      for (const g of w.pickups.items) if (g.active && g.kind === 'gem') g.pulled = true;
      break;
    case 'chest':
      openChest(w);
      break;
    case 'supply':
      if (w.cfg.mode !== 'hardcore') healPlayer(w, p.maxHp * 0.25);
      w.stats.gold += 15;
      for (const g of w.pickups.items) if (g.active && g.kind === 'gem') g.pulled = true;
      break;
  }
  emitFx(w, 'pickup', it.x, it.y, it.value, it.kind);
  w.bus.emit('LOOT_COLLECTED', { kind: it.kind, value: it.value });
  w.pickups.release(it);
}

export function updatePickups(w: World, dt: number): void {
  const p = w.player;
  const magnet = p.stats.magnet;
  const m2 = magnet * magnet;
  const collectR = p.r + 10;
  for (const it of w.pickups.items) {
    if (!it.active) continue;
    it.t += dt;
    const dx = p.x - it.x;
    const dy = p.y - it.y;
    const d2 = dx * dx + dy * dy;
    const pullable = it.kind !== 'chest' || d2 < 60 * 60;
    if (!it.pulled && pullable && d2 < m2) it.pulled = true;
    if (it.pulled && !p.dead) {
      const d = Math.sqrt(d2) || 1;
      const sp = 380 + it.t * 20;
      it.x += (dx / d) * sp * dt;
      it.y += (dy / d) * sp * dt;
    }
    if (d2 < collectR * collectR && !p.dead) collect(w, it);
  }
}
