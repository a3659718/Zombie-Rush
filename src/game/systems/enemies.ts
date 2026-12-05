import { ELITE_AFFIXES, ENEMY_BY_ID } from '../../config/enemies.config';
import { enemyDmgMult, enemyHpMult } from '../../config/balance.config';
import type { EnemyDef } from '../../types/game';
import { clamp } from '../core/math';
import { emitFx, MAX_NORMAL_ENEMY_RADIUS, type Enemy, type World } from '../session/world';
import { damageEnemy, damagePlayer, killEnemy } from './combat';
import { spawnEnemyProjectile } from './projectiles';
import { spawnHazard } from './hazards';
import { resolveObstacles } from './map';

export function spawnEnemy(w: World, def: EnemyDef, x: number, y: number, elite = false): Enemy | null {
  const e = w.enemies.acquire();
  if (!e) return null;
  const diff = w.balance.difficulty[w.cfg.difficulty];
  const hpMult =
    enemyHpMult(w.balance, w.time) * diff.hp * w.mods.enemyHp * (w.cfg.mode === 'hardcore' ? 1.15 : 1);
  e.id = w.nextEnemyId++;
  e.def = def;
  e.x = e.px = x;
  e.y = e.py = y;
  e.vx = e.vy = e.kbx = e.kby = 0;
  e.r = def.radius;
  e.maxHp = e.hp = def.hp * hpMult;
  e.speed = def.speed * (1 + w.balance.enemyScaling.speedPerSec * Math.min(w.time, 180));
  e.damage = def.damage * enemyDmgMult(w.balance, w.time);
  e.atkT = def.attackCooldown * 0.5;
  e.slowT = 0;
  e.slowF = 1;
  e.frozenT = 0;
  e.burnT = 0;
  e.burnDps = 0;
  e.burnSrc = null;
  e.flash = 0;
  e.elite = elite || def.id === 'elite';
  e.affix = null;
  e.boss = null;
  e.state = 0;
  e.stateT = def.attackCooldown * (0.5 + w.rng.next());
  e.dirX = e.dirY = 0;
  e.trailT = 1;
  e.facing = Math.atan2(w.player.y - y, w.player.x - x);
  e.hitT.fill(-10);
  e.dying = false;
  e.lastSource = '';
  if (e.elite) {
    const el = w.balance.elite;
    e.maxHp = e.hp = e.hp * el.hpMult;
    e.r = Math.min(MAX_NORMAL_ENEMY_RADIUS, e.r * el.radiusMult);
    e.damage *= el.dmgMult;
    e.affix = w.rng.pick(ELITE_AFFIXES);
    if (e.affix === 'swift') e.speed *= 1.45;
    if (e.affix === 'giant') {
      e.maxHp = e.hp = e.hp * 1.5;
      e.r = MAX_NORMAL_ENEMY_RADIUS;
    }
  }
  return e;
}

/** Spawn helper used by summoners & bosses: telegraphed ring around (x,y). */
export function summonAround(
  w: World,
  enemyId: string,
  count: number,
  x: number,
  y: number,
  radius: number,
): void {
  const def = ENEMY_BY_ID[enemyId];
  if (!def) return;
  for (let i = 0; i < count; i++) {
    if (w.enemies.active >= w.enemyMaxActive + 40) return;
    const a = (i / count) * Math.PI * 2 + w.rng.next() * 0.5;
    const sx = x + Math.cos(a) * radius;
    const sy = y + Math.sin(a) * radius;
    // never spawn directly on top of the player
    if ((sx - w.player.x) ** 2 + (sy - w.player.y) ** 2 < 90 * 90) continue;
    const e = spawnEnemy(w, def, sx, sy);
    if (e) {
      e.atkT = 0.8;
      emitFx(w, 'spawn', sx, sy, def.radius, def.color);
    }
  }
}

/** Main enemy update: AI, movement, status, separation, contact damage. */
export function updateEnemies(w: World, dt: number): void {
  const p = w.player;
  const items = w.enemies.items;
  const tick = w.tick;
  const friction = 1;
  for (let i = 0; i < items.length; i++) {
    const e = items[i];
    if (!e.active || e.boss) continue;
    e.px = e.x;
    e.py = e.y;
    if (e.flash > 0) e.flash -= dt;
    if (e.atkT > 0) e.atkT -= dt;
    // status effects
    if (e.burnT > 0) {
      e.burnT -= dt;
      const bd = e.burnDps * dt;
      e.hp -= bd;
      w.stats.damageDealt += bd;
      if (e.burnSrc) e.burnSrc.damage += bd;
      if (e.hp <= 0) {
        e.lastSource = e.burnSrc?.def.id ?? 'burn';
        killEnemy(w, e);
        continue;
      }
    }
    if (e.affix === 'regenerating') e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * dt);
    if (e.slowT > 0) e.slowT -= dt;
    else e.slowF = 1;
    let speedMul = e.slowF;
    if (e.frozenT > 0) {
      e.frozenT -= dt;
      speedMul = 0;
    }

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    let mvx = nx;
    let mvy = ny;
    let spd = e.speed * speedMul;

    // AI decisions: staggered by id so not every enemy thinks every tick
    const think = (e.id + tick) % 3 === 0;
    switch (e.def.behavior) {
      case 'ranged': {
        const keep = e.def.attackRange * 0.75;
        if (dist < keep * 0.8) {
          mvx = -nx;
          mvy = -ny; // retreat
        } else if (dist < keep * 1.1) {
          mvx = -ny * 0.6;
          mvy = nx * 0.6; // strafe
        }
        if (e.state === 1) {
          spd *= 0.2;
          e.stateT -= dt;
          if (e.stateT <= 0) {
            spawnEnemyProjectile(w, e.x, e.y, nx * 200, ny * 200, e.damage, 8, e.def.id);
            e.state = 0;
            e.atkT = e.def.attackCooldown;
          }
        } else if (think && e.atkT <= 0 && dist < e.def.attackRange && e.frozenT <= 0) {
          e.state = 1;
          e.stateT = 0.45; // telegraph
          e.flash = 0.45;
        }
        break;
      }
      case 'charger': {
        if (e.state === 1) {
          // telegraph: stand still, aim locked
          spd = 0;
          e.stateT -= dt;
          if (e.stateT <= 0) {
            e.state = 2;
            e.stateT = 0.55;
          }
        } else if (e.state === 2) {
          mvx = e.dirX;
          mvy = e.dirY;
          spd = 430 * speedMul;
          e.stateT -= dt;
          if (e.stateT <= 0) {
            e.state = 3;
            e.stateT = 0.6;
          }
        } else if (e.state === 3) {
          spd *= 0.3;
          e.stateT -= dt;
          if (e.stateT <= 0) {
            e.state = 0;
            e.atkT = e.def.attackCooldown;
          }
        } else if (think && e.atkT <= 0 && dist < e.def.attackRange && e.frozenT <= 0) {
          e.state = 1;
          e.stateT = 0.75;
          e.dirX = nx;
          e.dirY = ny;
        }
        break;
      }
      case 'exploder': {
        if (e.state === 1) {
          spd = 0;
          e.stateT -= dt;
          if (e.stateT <= 0) {
            const r = 72;
            emitFx(w, 'explosion', e.x, e.y, r, '#ff7b00');
            if ((p.x - e.x) ** 2 + (p.y - e.y) ** 2 < (r + p.r) ** 2)
              damagePlayer(w, e.damage, e.def.id, true);
            e.lastSource = 'self';
            killEnemy(w, e);
            continue;
          }
        } else if (dist < e.def.attackRange + p.r && e.frozenT <= 0) {
          e.state = 1;
          e.stateT = 0.8;
        }
        break;
      }
      case 'summoner': {
        if (dist < 300) {
          mvx = -nx;
          mvy = -ny;
          spd *= 0.8;
        }
        if (think && e.atkT <= 0 && dist < 520) {
          e.atkT = e.def.attackCooldown;
          summonAround(w, 'crawler', 3, e.x, e.y, 40);
        }
        break;
      }
      case 'trailIce':
      case 'trailToxic': {
        e.trailT -= dt;
        if (e.trailT <= 0) {
          e.trailT = 1.6;
          const ice = e.def.behavior === 'trailIce';
          spawnHazard(w, {
            kind: ice ? 'ice' : 'toxic',
            owner: 'enemy',
            x: e.x,
            y: e.y,
            r: 32,
            delay: 0.3,
            life: 3,
            damage: ice ? 0 : 5,
            source: e.def.id,
            slow: ice ? 0.6 : 1,
          });
        }
        break;
      }
      default:
        break;
    }

    if (e.state !== 2 || e.def.behavior !== 'charger') e.facing = Math.atan2(ny, nx);

    // desired velocity with smoothing (friction) + knockback impulse decay
    const tvx = mvx * spd;
    const tvy = mvy * spd;
    e.vx += (tvx - e.vx) * Math.min(1, 10 * dt * friction);
    e.vy += (tvy - e.vy) * Math.min(1, 10 * dt * friction);
    e.x += (e.vx + e.kbx) * dt;
    e.y += (e.vy + e.kby) * dt;
    const kbDecay = Math.max(0, 1 - 9 * dt);
    e.kbx *= kbDecay;
    e.kby *= kbDecay;

    // contact damage
    const cr = e.r + p.r;
    if (dist < cr && e.atkT <= 0 && e.def.behavior !== 'exploder') {
      const dmg = e.state === 2 ? e.damage * 1.6 : e.damage;
      damagePlayer(w, dmg, e.def.id);
      e.atkT = e.def.attackCooldown;
    }
  }
  separateEnemies(w);
  clampEnemiesToArena(w);
}

/** Local separation using the spatial grid; half of the enemies are processed each tick. */
function separateEnemies(w: World): void {
  const items = w.enemies.items;
  const buf = w.queryBuf2;
  const parity = w.tick & 1;
  for (let i = parity; i < items.length; i += 2) {
    const e = items[i];
    if (!e.active || e.boss) continue;
    const n = w.grid.query(e.x, e.y, e.r * 2, buf);
    let pushed = 0;
    for (let k = 0; k < n && pushed < 6; k++) {
      const o = items[buf[k]];
      if (o === e || !o.active) continue;
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const rr = e.r + o.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 0.01;
      const push = (rr - d) * 0.5;
      const ux = d2 > 0 ? dx / d : Math.cos(e.id);
      const uy = d2 > 0 ? dy / d : Math.sin(e.id);
      e.x += ux * push;
      e.y += uy * push;
      o.x -= ux * push;
      o.y -= uy * push;
      pushed++;
    }
  }
}

function clampEnemiesToArena(w: World): void {
  const s = w.map.size;
  for (const e of w.enemies.items) {
    if (!e.active) continue;
    e.x = clamp(e.x, -s + e.r, s - e.r);
    e.y = clamp(e.y, -s + e.r, s - e.r);
    if (!e.boss || e.boss.mode !== 'attack') resolveObstacles(w, e, e.r);
  }
}

/** Applies continuous player-owned hazards like burning ground to enemies. */
export function applyEnemyDot(w: World, e: Enemy, amount: number): void {
  damageEnemy(w, e, amount, null, 0, e.x, e.y, 0, undefined, 'hazard');
}
