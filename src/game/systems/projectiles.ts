import type { StatusEffects } from '../../types/game';
import { emitFx, type Projectile, type WeaponInstance, type World } from '../session/world';
import { damageEnemy, damagePlayer, enemiesInRadius } from './combat';

export function spawnProjectile(
  w: World,
  wi: WeaponInstance | null,
  x: number,
  y: number,
  vx: number,
  vy: number,
  opts: {
    r: number;
    damage: number;
    crit: number;
    pierce: number;
    life: number;
    knockback: number;
    mode?: 0 | 1;
    explode?: number;
    status?: StatusEffects;
    color: string;
    slot: number;
  },
): Projectile | null {
  const p = w.projectiles.acquire();
  if (!p) return null;
  p.x = p.px = x;
  p.y = p.py = y;
  p.vx = vx;
  p.vy = vy;
  p.speed = Math.hypot(vx, vy);
  p.r = opts.r;
  p.damage = opts.damage;
  p.crit = opts.crit;
  p.pierce = opts.pierce;
  p.life = opts.life;
  p.t = 0;
  p.knockback = opts.knockback;
  p.weapon = wi;
  p.slot = opts.slot;
  p.mode = opts.mode ?? 0;
  p.explode = opts.explode ?? 0;
  p.status = opts.status;
  p.hitIds.length = 0;
  p.color = opts.color;
  return p;
}

export function spawnEnemyProjectile(
  w: World,
  x: number,
  y: number,
  vx: number,
  vy: number,
  damage: number,
  r: number,
  source: string,
): void {
  if (w.enemyProjectiles.active >= w.balance.maxEnemyProjectiles) return;
  const b = w.enemyProjectiles.acquire();
  if (!b) return;
  b.x = b.px = x;
  b.y = b.py = y;
  b.vx = vx;
  b.vy = vy;
  b.damage = damage;
  b.r = r;
  b.life = 6;
  b.source = source;
  b.reflected = false;
}

function explode(w: World, pr: Projectile): void {
  const radius = pr.explode * w.player.stats.area;
  emitFx(w, 'explosion', pr.x, pr.y, radius, pr.color);
  const n = enemiesInRadius(w, pr.x, pr.y, radius, w.queryBuf2);
  const items = w.enemies.items;
  for (let i = 0; i < n; i++) {
    const e = items[w.queryBuf2[i]];
    damageEnemy(w, e, pr.damage * 0.6, pr.weapon, pr.crit, pr.x, pr.y, pr.knockback, pr.status);
  }
}

export function updateProjectiles(w: World, dt: number): void {
  const pl = w.player;
  const items = w.enemies.items;
  for (const pr of w.projectiles.items) {
    if (!pr.active) continue;
    pr.px = pr.x;
    pr.py = pr.y;
    pr.t += dt;
    if (pr.mode === 1 && pr.t >= pr.life * 0.5) {
      pr.mode = 2; // boomerang turns around and may hit everything again
      pr.hitIds.length = 0;
    }
    if (pr.mode === 1) {
      const k = Math.max(0.15, 1 - pr.t / (pr.life * 0.5));
      pr.x += pr.vx * k * dt;
      pr.y += pr.vy * k * dt;
    } else if (pr.mode === 2) {
      const dx = pl.x - pr.x;
      const dy = pl.y - pr.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = pr.speed * Math.min(1.6, 0.4 + (pr.t - pr.life * 0.5) * 2);
      pr.x += (dx / d) * sp * dt;
      pr.y += (dy / d) * sp * dt;
      if (d < 24 || pr.t > pr.life * 2) {
        w.projectiles.release(pr);
        continue;
      }
    } else {
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.t >= pr.life) {
        if (pr.explode > 0) explode(w, pr);
        w.projectiles.release(pr);
        continue;
      }
    }
    const n = enemiesInRadius(w, pr.x, pr.y, pr.r);
    let consumed = false;
    for (let i = 0; i < n; i++) {
      const e = items[w.queryBuf[i]];
      if (!e.active || e.dying || pr.hitIds.includes(e.id)) continue;
      pr.hitIds.push(e.id);
      if (pr.explode > 0) {
        explode(w, pr);
        damageEnemy(
          w,
          e,
          pr.damage,
          pr.weapon,
          pr.crit,
          pr.x - pr.vx * 0.05,
          pr.y - pr.vy * 0.05,
          pr.knockback,
          pr.status,
        );
        consumed = true;
        break;
      }
      damageEnemy(
        w,
        e,
        pr.damage,
        pr.weapon,
        pr.crit,
        pr.x - pr.vx * 0.05,
        pr.y - pr.vy * 0.05,
        pr.knockback,
        pr.status,
      );
      emitFx(w, 'hit', pr.x, pr.y, 0, pr.color);
      if (pr.mode === 0) {
        if (pr.pierce <= 0) {
          consumed = true;
          break;
        }
        pr.pierce--;
      }
    }
    if (consumed) w.projectiles.release(pr);
    else if (pr.hitIds.length > 24) pr.hitIds.splice(0, 12); // bounded memory for long-lived piercers
  }

  // enemy bullets
  const s = w.map.size + 100;
  for (const b of w.enemyProjectiles.items) {
    if (!b.active) continue;
    b.px = b.x;
    b.py = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || Math.abs(b.x) > s || Math.abs(b.y) > s) {
      w.enemyProjectiles.release(b);
      continue;
    }
    if (b.reflected) {
      const n = enemiesInRadius(w, b.x, b.y, b.r);
      if (n > 0) {
        const e = items[w.queryBuf[0]];
        damageEnemy(
          w,
          e,
          b.damage * 3 * pl.stats.might,
          null,
          0,
          b.x,
          b.y,
          40,
          undefined,
          'reflectiveBarrier',
        );
        w.enemyProjectiles.release(b);
      }
      continue;
    }
    const rr = b.r + pl.r * 0.8;
    if ((b.x - pl.x) ** 2 + (b.y - pl.y) ** 2 < rr * rr) {
      damagePlayer(w, b.damage, b.source);
      w.enemyProjectiles.release(b);
    }
  }
}
