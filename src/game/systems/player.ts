import type { PlayerInput } from '../input/PlayerInput';
import { TAU } from '../core/math';
import { emitFx, SLOT_SKILL, type World } from '../session/world';
import { damageEnemy, enemiesInRadius, healPlayer } from './combat';
import { spawnProjectile } from './projectiles';
import { clampToArena, pointBlocked, resolveObstacles } from './map';

/** PlayerController: movement (with map friction), regen, timers and the active skill. */
export function updatePlayer(w: World, input: PlayerInput, dt: number): void {
  const p = w.player;
  p.px = p.x;
  p.py = p.y;
  if (p.dead) return;
  if (p.iframes > 0) p.iframes -= dt;
  if (p.invulnT > 0) p.invulnT -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (p.slowT > 0) p.slowT -= dt;
  if (p.skillCd > 0) p.skillCd -= dt;
  if (p.skillActiveT > 0) p.skillActiveT -= dt;

  let mx = input.moveX;
  let my = input.moveY;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  p.moving = len > 0.05;
  if (p.moving) {
    const l = Math.hypot(mx, my) || 1;
    p.facingX = mx / l;
    p.facingY = my / l;
  }
  let speed = p.char.moveSpeed * p.stats.moveSpeed * w.mods.playerSpeed;
  if (p.slowT > 0) speed *= 0.6;
  if (p.skillActiveT > 0 && p.char.skill.kind === 'heal') speed *= 1.3;
  const tvx = mx * speed;
  const tvy = my * speed;
  const f = Math.min(1, w.map.friction * 14 * dt);
  p.vx += (tvx - p.vx) * f;
  p.vy += (tvy - p.vy) * f;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToArena(w, p, p.r);
  resolveObstacles(w, p, p.r);

  if (p.stats.regen > 0 && w.cfg.mode !== 'hardcore') healPlayer(w, p.stats.regen * dt);
  // hardcore: no healing of any kind (Adrenaline still gives its speed boost)
  if (p.skillActiveT > 0 && p.char.skill.kind === 'heal' && w.cfg.mode !== 'hardcore')
    healPlayer(w, (p.maxHp * p.char.skill.power * dt) / p.char.skill.duration);

  if (input.skill && p.skillCd <= 0) activateSkill(w);
}

export function skillCooldown(w: World): number {
  return w.player.char.skill.cooldown * w.player.stats.skillCdMult;
}

export function activateSkill(w: World): boolean {
  const p = w.player;
  if (p.dead || p.skillCd > 0) return false;
  const sk = p.char.skill;
  p.skillCd = skillCooldown(w);
  const items = w.enemies.items;
  const might = p.stats.might;
  switch (sk.kind) {
    case 'heal':
      p.skillActiveT = sk.duration;
      emitFx(w, 'heal', p.x, p.y, 0);
      break;
    case 'bulletRing':
      for (let i = 0; i < sk.radius; i++) {
        const a = (i / sk.radius) * TAU;
        spawnProjectile(w, null, p.x, p.y, Math.cos(a) * 620, Math.sin(a) * 620, {
          r: 6,
          damage: sk.power * might,
          crit: p.stats.crit,
          pierce: 2,
          life: 0.8,
          knockback: 40,
          color: '#ffd166',
          slot: SLOT_SKILL,
        });
      }
      break;
    case 'turret':
      w.turrets.push({
        x: p.x,
        y: p.y,
        life: sk.duration,
        cd: 0.2,
        weapon: null,
        damage: sk.power,
        range: 420,
        fireRate: 0.18,
        angle: 0,
      });
      break;
    case 'pulse':
    case 'flameBurst':
    case 'frostNova': {
      const n = enemiesInRadius(w, p.x, p.y, sk.radius);
      const status =
        sk.kind === 'flameBurst'
          ? { burn: { dps: 12, duration: 3 } }
          : sk.kind === 'frostNova'
            ? { slow: { factor: 0.2, duration: sk.duration }, freezeChance: 0.5 }
            : undefined;
      for (let i = 0; i < n; i++)
        damageEnemy(
          w,
          items[w.queryBuf[i]],
          sk.power * might,
          null,
          p.stats.crit,
          p.x,
          p.y,
          sk.kind === 'pulse' ? 260 : 80,
          status,
          'skill',
        );
      // pulse also clears enemy bullets
      if (sk.kind === 'pulse')
        for (const b of w.enemyProjectiles.items)
          if (b.active && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < sk.radius ** 2) w.enemyProjectiles.release(b);
      emitFx(
        w,
        'nova',
        p.x,
        p.y,
        sk.radius,
        sk.kind === 'flameBurst' ? '#ff6b35' : sk.kind === 'frostNova' ? '#a2d2ff' : '#cdb4db',
      );
      break;
    }
    case 'blink': {
      // facing is a unit vector; only fall back to "right" when it has never been set
      const fl = Math.hypot(p.facingX, p.facingY);
      const fx = fl > 0 ? p.facingX / fl : 1;
      const fy = fl > 0 ? p.facingY / fl : 0;
      let dist = sk.radius;
      // shorten the blink if the destination is blocked
      while (dist > 20 && pointBlocked(w, p.x + fx * dist, p.y + fy * dist, p.r)) dist -= 20;
      emitFx(w, 'blink', p.x, p.y, 0, '', p.x + fx * dist, p.y + fy * dist);
      p.x += fx * dist;
      p.y += fy * dist;
      p.px = p.x;
      p.py = p.y;
      p.invulnT = Math.max(p.invulnT, sk.duration);
      break;
    }
    case 'invulnerable':
      p.invulnT = Math.max(p.invulnT, sk.duration);
      p.skillActiveT = sk.duration;
      break;
  }
  w.bus.emit('SKILL_USED', { kind: sk.kind });
  return true;
}
