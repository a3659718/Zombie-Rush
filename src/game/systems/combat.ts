import type { StatusEffects } from '../../types/game';
import {
  MAX_NORMAL_ENEMY_RADIUS,
  emitFx,
  type Enemy,
  type WeaponInstance,
  type World,
} from '../session/world';
import { dropLoot } from './loot';

/**
 * Collects enemies (normal via spatial grid + bosses) whose body overlaps the circle (x,y,r).
 * Results are written into w.queryBuf as pool indices; returns count.
 */
export function enemiesInRadius(
  w: World,
  x: number,
  y: number,
  r: number,
  out: Int32Array = w.queryBuf,
): number {
  const n0 = w.grid.query(x, y, r + MAX_NORMAL_ENEMY_RADIUS, out);
  let n = 0;
  const items = w.enemies.items;
  for (let i = 0; i < n0; i++) {
    const e = items[out[i]];
    if (!e.active || e.dying) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const rr = r + e.r;
    w.stats.collisionChecks++;
    if (dx * dx + dy * dy <= rr * rr) out[n++] = out[i];
  }
  for (const b of w.bosses) {
    if (!b.active || b.dying || n >= out.length) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const rr = r + b.r;
    if (dx * dx + dy * dy <= rr * rr) out[n++] = b.poolIndex;
  }
  return n;
}

export function nearestEnemy(w: World, x: number, y: number, range: number): Enemy | null {
  const n = enemiesInRadius(w, x, y, range, w.queryBuf2);
  let best: Enemy | null = null;
  let bestD = Infinity;
  const items = w.enemies.items;
  for (let i = 0; i < n; i++) {
    const e = items[w.queryBuf2[i]];
    if (e.boss && e.boss.mode === 'intro') continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function isTargetable(e: Enemy): boolean {
  return e.active && !e.dying && !(e.boss && (e.boss.mode === 'intro' || e.boss.mode === 'transition'));
}

/**
 * Deals damage to an enemy. Handles crit, resistances, status effects, knockback and death.
 * Returns damage actually dealt.
 */
export function damageEnemy(
  w: World,
  e: Enemy,
  base: number,
  weapon: WeaponInstance | null,
  critChance: number,
  srcX: number,
  srcY: number,
  knockback: number,
  status?: StatusEffects,
  sourceId = '',
): number {
  if (!e.active || e.dying) return 0;
  if (e.boss && (e.boss.mode === 'intro' || e.boss.mode === 'transition')) return 0;
  const p = w.player;
  let dmg = base;
  const isCrit = critChance > 0 && w.rng.next() < critChance;
  if (isCrit) dmg *= p.stats.critDamage;
  // frontal shield reduction
  const front = e.def.resist?.front;
  if (front && !e.boss) {
    const ang = Math.atan2(srcY - e.y, srcX - e.x);
    let d = Math.abs(ang - e.facing);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < Math.PI / 3) dmg *= 1 - front;
  }
  if (e.affix === 'armored') dmg *= 0.7;
  if (dmg <= 0) return 0;
  e.hp -= dmg;
  e.flash = 0.1;
  w.stats.damageDealt += dmg;
  if (weapon) weapon.damage += dmg;
  e.lastSource = weapon?.def.id ?? sourceId;
  emitFx(w, isCrit ? 'crit' : 'dmg', e.x, e.y - e.r, dmg, '');

  if (knockback !== 0 && !e.boss) {
    const kb = knockback * (1 - e.def.knockbackResist);
    const dx = e.x - srcX;
    const dy = e.y - srcY;
    const len = Math.hypot(dx, dy) || 1;
    e.kbx += (dx / len) * kb;
    e.kby += (dy / len) * kb;
  }
  if (status) {
    if (status.slow) {
      const resist = e.def.resist?.slow ?? 0;
      const f = 1 - (1 - status.slow.factor) * (1 - resist) * (e.boss ? 0.4 : 1);
      if (f < e.slowF || e.slowT <= 0) e.slowF = f;
      e.slowT = Math.max(e.slowT, status.slow.duration);
    }
    if (status.burn) {
      e.burnT = Math.max(e.burnT, status.burn.duration * (1 - (e.def.resist?.burn ?? 0)));
      e.burnDps = Math.max(e.burnDps, status.burn.dps * p.stats.might);
      e.burnSrc = weapon;
    }
    if (status.freezeChance && !e.boss && w.rng.next() < status.freezeChance) e.frozenT = 1.2;
  }
  if (e.hp <= 0) killEnemy(w, e);
  return dmg;
}

export function killEnemy(w: World, e: Enemy): void {
  if (!e.active || e.dying) return; // guard: an enemy can only die once
  e.dying = true;
  const src = e.lastSource;
  for (const wi of w.player.weapons) {
    if (wi.def.id === src) {
      wi.kills++;
      break;
    }
  }
  w.stats.kills++;
  w.killsThisTick++;
  if (e.elite) {
    w.stats.eliteKills++;
    w.eliteKillsThisTick++;
  }
  emitFx(w, e.boss ? 'bossDeath' : 'death', e.x, e.y, e.r, e.boss ? e.boss.def.color : e.def.color);
  dropLoot(w, e);
  if (e.boss) {
    const b = e.boss;
    b.mode = 'defeated';
    w.stats.bossKills++;
    if (!b.mini && !w.stats.bossesDefeated.includes(b.def.id)) w.stats.bossesDefeated.push(b.def.id);
    w.bus.emit('BOSS_DEFEATED', { id: b.def.id, mini: b.mini });
    w.bosses = w.bosses.filter((x) => x !== e);
    if (!b.mini) onFinalBossDefeated(w);
  }
  e.boss = null;
  w.enemies.release(e);
}

function onFinalBossDefeated(w: World): void {
  if (w.cfg.mode === 'bossRush') {
    w.bossRushIndex++;
    w.pendingLevelUps += 2;
    if (w.bossRushIndex >= w.balance.bossRush.count) w.finalBossDefeated = true;
    return;
  }
  if (w.cfg.mode === 'endless') {
    w.pendingLevelUps += 1;
    return;
  }
  w.finalBossDefeated = true;
}

export function damagePlayer(w: World, amount: number, source: string, ignoreIframes = false): void {
  const p = w.player;
  if (p.dead || w.cfg.benchmark) return;
  if (p.invulnT > 0) return;
  if (p.iframes > 0 && !ignoreIframes) return;
  const diff = w.balance.difficulty[w.cfg.difficulty];
  let dmg = amount * diff.damage * w.mods.enemyDmg * (w.cfg.mode === 'hardcore' ? 1.2 : 1);
  dmg = Math.max(1, dmg - p.stats.armor);
  p.hp -= dmg;
  p.iframes = w.balance.player.iframes;
  p.hurtFlash = 0.2;
  w.stats.damageTaken += dmg;
  w.stats.lastDamageSource = source;
  emitFx(w, 'playerHit', p.x, p.y, dmg);
  const frac = Math.max(0, p.hp) / p.maxHp;
  if (frac < w.stats.minHpFraction) w.stats.minHpFraction = frac;
  w.bus.emit('PLAYER_DAMAGED', { amount: dmg, hp: p.hp, source });
  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = true;
    w.bus.emit('PLAYER_DIED', { cause: source });
  }
}

export function healPlayer(w: World, amount: number): void {
  const p = w.player;
  if (p.dead || amount <= 0) return;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount);
  const healed = p.hp - before;
  if (healed > 0.5) {
    emitFx(w, 'heal', p.x, p.y, healed);
    w.bus.emit('PLAYER_HEALED', { amount: healed, hp: p.hp });
  }
}
