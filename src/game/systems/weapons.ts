import { TAU } from '../core/math';
import { emitFx, SLOT_TURRET, type Enemy, type WeaponInstance, type World } from '../session/world';
import { damageEnemy, enemiesInRadius, isTargetable, nearestEnemy } from './combat';
import { spawnProjectile } from './projectiles';
import { spawnHazard } from './hazards';

/**
 * WeaponManager: one routine per weapon kind. All timing uses the fixed simulation dt,
 * so weapons stop automatically whenever the simulation is paused.
 */
export function updateWeapons(w: World, dt: number): void {
  const p = w.player;
  if (p.dead) return;
  for (const wi of p.weapons) {
    wi.cd -= dt;
    switch (wi.def.kind) {
      case 'projectile':
        fireProjectile(w, wi);
        break;
      case 'spread':
        fireSpread(w, wi);
        break;
      case 'boomerang':
        fireBoomerang(w, wi);
        break;
      case 'orbit':
        updateOrbit(w, wi, dt);
        break;
      case 'aura':
        updateAura(w, wi);
        break;
      case 'strike':
        fireStrike(w, wi);
        break;
      case 'beam':
        fireBeam(w, wi);
        break;
      case 'meteor':
        fireMeteor(w, wi);
        break;
      case 'tornado':
        spawnTornado(w, wi);
        break;
      case 'drone':
        updateDrones(w, wi, dt);
        break;
      case 'turret':
        deployTurret(w, wi);
        break;
      case 'shield':
        updateShield(w, wi);
        break;
    }
  }
  updateTornadoes(w, dt);
  updateTurrets(w, dt);
}

function countFire(w: World, wi: WeaponInstance): void {
  w.firedThisTick[wi.def.id] = (w.firedThisTick[wi.def.id] ?? 0) + 1;
}

function randomEnemyInRange(w: World, x: number, y: number, range: number): Enemy | null {
  const n = enemiesInRadius(w, x, y, range, w.queryBuf2);
  if (n === 0) return null;
  for (let tries = 0; tries < 4; tries++) {
    const e = w.enemies.items[w.queryBuf2[Math.floor(w.rng.next() * n)]];
    if (isTargetable(e)) return e;
  }
  return null;
}

function fireProjectile(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  let ang: number;
  if (wi.def.targeting === 'facing') {
    ang = Math.atan2(p.facingY, p.facingX);
  } else {
    const t = nearestEnemy(w, p.x, p.y, s.range);
    if (!t) {
      wi.cd = 0.05;
      return;
    }
    ang = Math.atan2(t.y - p.y, t.x - p.x);
  }
  wi.cd = s.cooldown;
  const n = s.count;
  const step = wi.def.targeting === 'facing' ? 0.22 : 0.12;
  for (let i = 0; i < n; i++) {
    let a = ang + (i - (n - 1) / 2) * step;
    if (s.spread) a += (w.rng.next() - 0.5) * s.spread;
    spawnProjectile(w, wi, p.x, p.y, Math.cos(a) * s.speed, Math.sin(a) * s.speed, {
      r: s.area,
      damage: s.damage,
      crit: s.crit,
      pierce: s.pierce,
      life: s.duration,
      knockback: s.knockback,
      explode: wi.def.explode,
      status: wi.def.status,
      color: wi.def.color,
      slot: wi.slot,
    });
  }
  countFire(w, wi);
}

function fireSpread(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  const t = nearestEnemy(w, p.x, p.y, s.range);
  if (!t) {
    wi.cd = 0.05;
    return;
  }
  wi.cd = s.cooldown;
  const ang = Math.atan2(t.y - p.y, t.x - p.x);
  const spread = s.spread ?? 0.7;
  const n = s.count;
  for (let i = 0; i < n; i++) {
    const a = ang + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread) + (w.rng.next() - 0.5) * 0.06;
    const sp = s.speed * (0.85 + w.rng.next() * 0.3);
    spawnProjectile(w, wi, p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, {
      r: s.area,
      damage: s.damage,
      crit: s.crit,
      pierce: s.pierce,
      life: s.duration,
      knockback: s.knockback,
      explode: wi.def.explode,
      status: wi.def.status,
      color: wi.def.color,
      slot: wi.slot,
    });
  }
  countFire(w, wi);
}

function fireBoomerang(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  const t = nearestEnemy(w, p.x, p.y, s.range);
  const base = t ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(p.facingY, p.facingX);
  wi.cd = s.cooldown;
  const n = s.count;
  for (let i = 0; i < n; i++) {
    const a = base + (n >= 4 ? (i / n) * TAU : (i - (n - 1) / 2) * 0.45);
    spawnProjectile(w, wi, p.x, p.y, Math.cos(a) * s.speed, Math.sin(a) * s.speed, {
      r: s.area,
      damage: s.damage,
      crit: s.crit,
      pierce: 999,
      life: s.duration,
      knockback: s.knockback,
      mode: 1,
      color: wi.def.color,
      slot: wi.slot,
    });
  }
  countFire(w, wi);
}

function updateOrbit(w: World, wi: WeaponInstance, dt: number): void {
  const p = w.player;
  const s = wi.stats;
  wi.angle = (wi.angle + s.speed * dt) % TAU;
  const bladeR = 14 * Math.sqrt(w.player.stats.area);
  const items = w.enemies.items;
  for (let i = 0; i < s.count; i++) {
    const a = wi.angle + (i / s.count) * TAU;
    // evolved form alternates two rings
    const ring = wi.def.evolved && i % 2 === 1 ? s.area * 0.6 : s.area;
    const bx = p.x + Math.cos(a) * ring;
    const by = p.y + Math.sin(a) * ring;
    const n = enemiesInRadius(w, bx, by, bladeR);
    for (let k = 0; k < n; k++) {
      const e = items[w.queryBuf[k]];
      if (w.time - e.hitT[wi.slot] < s.cooldown) continue;
      e.hitT[wi.slot] = w.time;
      damageEnemy(w, e, s.damage, wi, s.crit, p.x, p.y, s.knockback, wi.def.status);
      emitFx(w, 'hit', bx, by, 0, wi.def.color);
    }
  }
}

function updateAura(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  wi.cd = s.cooldown;
  const n = enemiesInRadius(w, p.x, p.y, s.area);
  const items = w.enemies.items;
  for (let i = 0; i < n; i++) {
    const e = items[w.queryBuf[i]];
    damageEnemy(w, e, s.damage, wi, s.crit, p.x, p.y, s.knockback, wi.def.status);
  }
  if (wi.def.id === 'electricField' || wi.def.id === 'teslaStorm' || (wi.def.evolved && w.tick % 6 === 0))
    emitFx(w, 'pulse', p.x, p.y, s.area, wi.def.color);
}

function fireStrike(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  const first = randomEnemyInRange(w, p.x, p.y, s.range);
  if (!first) {
    wi.cd = 0.1;
    return;
  }
  wi.cd = s.cooldown;
  const items = w.enemies.items;
  const chain = wi.def.status?.chain ?? 0;
  for (let c = 0; c < s.count; c++) {
    const target = c === 0 ? first : randomEnemyInRange(w, p.x, p.y, s.range);
    if (!target) break;
    let tx = target.x;
    let ty = target.y;
    emitFx(w, 'bolt', tx, ty, s.area, wi.def.color);
    const n = enemiesInRadius(w, tx, ty, s.area);
    for (let i = 0; i < n; i++)
      damageEnemy(w, items[w.queryBuf[i]], s.damage, wi, s.crit, tx, ty, s.knockback, wi.def.status);
    // chain lightning: jump to nearby enemies
    let lastId = target.id;
    for (let j = 0; j < chain; j++) {
      const m = enemiesInRadius(w, tx, ty, 170, w.queryBuf2);
      let next: Enemy | null = null;
      for (let k = 0; k < m; k++) {
        const e = items[w.queryBuf2[k]];
        if (e.id !== lastId && isTargetable(e)) {
          next = e;
          break;
        }
      }
      if (!next) break;
      emitFx(w, 'chain', tx, ty, 0, wi.def.color, next.x, next.y);
      damageEnemy(w, next, s.damage * 0.7, wi, s.crit, tx, ty, 0, wi.def.status);
      tx = next.x;
      ty = next.y;
      lastId = next.id;
    }
  }
  countFire(w, wi);
}

function fireBeam(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  const t = nearestEnemy(w, p.x, p.y, s.range);
  if (!t) {
    wi.cd = 0.05;
    return;
  }
  wi.cd = s.cooldown;
  const base = Math.atan2(t.y - p.y, t.x - p.x);
  const items = w.enemies.items;
  for (let b = 0; b < s.count; b++) {
    const a = base + (b - (s.count - 1) / 2) * (s.count > 2 ? 0.45 : 0.3);
    const x2 = p.x + Math.cos(a) * s.range;
    const y2 = p.y + Math.sin(a) * s.range;
    emitFx(w, 'beam', p.x, p.y, s.area, wi.def.color, x2, y2);
    const mx = (p.x + x2) / 2;
    const my = (p.y + y2) / 2;
    const n = enemiesInRadius(w, mx, my, s.range / 2 + s.area);
    for (let i = 0; i < n; i++) {
      const e = items[w.queryBuf[i]];
      const abx = x2 - p.x;
      const aby = y2 - p.y;
      const tt = Math.max(0, Math.min(1, ((e.x - p.x) * abx + (e.y - p.y) * aby) / (abx * abx + aby * aby)));
      const cx = p.x + abx * tt;
      const cy = p.y + aby * tt;
      if ((e.x - cx) ** 2 + (e.y - cy) ** 2 > (s.area + e.r) ** 2) continue;
      damageEnemy(w, e, s.damage, wi, s.crit, p.x, p.y, s.knockback, wi.def.status);
    }
  }
  countFire(w, wi);
}

function fireMeteor(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  wi.cd = s.cooldown;
  for (let i = 0; i < s.count; i++) {
    const t = randomEnemyInRange(w, p.x, p.y, s.range);
    const x = t ? t.x : p.x + w.rng.range(-s.range, s.range) * 0.6;
    const y = t ? t.y : p.y + w.rng.range(-s.range, s.range) * 0.6;
    spawnHazard(w, {
      kind: 'meteor',
      owner: 'player',
      x,
      y,
      r: s.area,
      delay: s.duration + i * 0.12,
      life: 0.4,
      damage: s.damage,
      source: wi.def.id,
      once: true,
      weapon: wi,
      status: wi.def.status,
      knockback: s.knockback,
    });
  }
  countFire(w, wi);
}

function spawnTornado(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  wi.cd = s.cooldown + s.duration * 0.3;
  for (let i = 0; i < s.count; i++) {
    if (w.tornadoes.length >= 10) break;
    const a = w.rng.next() * TAU;
    w.tornadoes.push({
      x: p.x,
      y: p.y,
      dx: Math.cos(a),
      dy: Math.sin(a),
      life: s.duration,
      turnT: 0.6,
      weapon: wi,
    });
  }
  countFire(w, wi);
}

function updateTornadoes(w: World, dt: number): void {
  if (w.tornadoes.length === 0) return;
  const p = w.player;
  const items = w.enemies.items;
  for (let i = w.tornadoes.length - 1; i >= 0; i--) {
    const t = w.tornadoes[i];
    const wi = t.weapon;
    // tornado belongs to a weapon that was evolved away? keep using its (new) stats
    const s = wi.stats;
    t.life -= dt;
    if (t.life <= 0) {
      w.tornadoes.splice(i, 1);
      continue;
    }
    t.turnT -= dt;
    if (t.turnT <= 0) {
      t.turnT = 0.5 + w.rng.next() * 0.6;
      const target = wi.def.targeting === 'nearest' ? nearestEnemy(w, t.x, t.y, 400) : null;
      const a = target
        ? Math.atan2(target.y - t.y, target.x - t.x)
        : Math.atan2(t.dy, t.dx) + (w.rng.next() - 0.5) * 2;
      // drift back toward the player if it wanders too far
      const toP = (p.x - t.x) ** 2 + (p.y - t.y) ** 2 > 380 * 380 ? Math.atan2(p.y - t.y, p.x - t.x) : a;
      t.dx = Math.cos(toP);
      t.dy = Math.sin(toP);
    }
    t.x += t.dx * s.speed * dt;
    t.y += t.dy * s.speed * dt;
    const n = enemiesInRadius(w, t.x, t.y, s.area);
    for (let k = 0; k < n; k++) {
      const e = items[w.queryBuf[k]];
      if (w.time - e.hitT[wi.slot] < 0.35) continue;
      e.hitT[wi.slot] = w.time;
      damageEnemy(w, e, s.damage, wi, s.crit, t.x, t.y, s.knockback, wi.def.status);
    }
  }
}

function updateDrones(w: World, wi: WeaponInstance, dt: number): void {
  const p = w.player;
  const s = wi.stats;
  while (wi.drones.length < s.count) wi.drones.push({ x: p.x, y: p.y, cd: 0.2 * wi.drones.length });
  if (wi.drones.length > s.count) wi.drones.length = s.count;
  wi.angle = (wi.angle + 1.6 * dt) % TAU;
  const n = wi.drones.length;
  for (let i = 0; i < n; i++) {
    const d = wi.drones[i];
    const a = wi.angle + (i / n) * TAU;
    const tx = p.x + Math.cos(a) * 58;
    const ty = p.y + Math.sin(a) * 58;
    d.x += (tx - d.x) * Math.min(1, 8 * dt);
    d.y += (ty - d.y) * Math.min(1, 8 * dt);
    d.cd -= dt;
    if (d.cd > 0) continue;
    const t = nearestEnemy(w, d.x, d.y, s.range);
    if (!t) {
      d.cd = 0.1;
      continue;
    }
    d.cd = s.cooldown;
    const ang = Math.atan2(t.y - d.y, t.x - d.x);
    spawnProjectile(w, wi, d.x, d.y, Math.cos(ang) * s.speed, Math.sin(ang) * s.speed, {
      r: s.area,
      damage: s.damage,
      crit: s.crit,
      pierce: s.pierce,
      life: s.duration,
      knockback: s.knockback,
      color: wi.def.color,
      slot: wi.slot,
    });
    countFire(w, wi);
  }
}

function deployTurret(w: World, wi: WeaponInstance): void {
  if (wi.cd > 0) return;
  const p = w.player;
  const s = wi.stats;
  wi.cd = s.cooldown;
  for (let i = 0; i < s.count; i++) {
    if (w.turrets.length >= 8) w.turrets.shift();
    const a = w.rng.next() * TAU;
    w.turrets.push({
      x: p.x + Math.cos(a) * 30,
      y: p.y + Math.sin(a) * 30,
      life: s.duration,
      cd: 0.3,
      weapon: wi,
      damage: s.damage,
      range: s.range,
      fireRate: wi.def.evolved ? 0.25 : 0.5,
      angle: a,
    });
  }
  countFire(w, wi);
}

export function updateTurrets(w: World, dt: number): void {
  for (let i = w.turrets.length - 1; i >= 0; i--) {
    const t = w.turrets[i];
    t.life -= dt;
    if (t.life <= 0) {
      w.turrets.splice(i, 1);
      continue;
    }
    t.cd -= dt;
    if (t.cd > 0) continue;
    const target = nearestEnemy(w, t.x, t.y, t.range);
    if (!target) {
      t.cd = 0.15;
      continue;
    }
    t.cd = t.fireRate;
    t.angle = Math.atan2(target.y - t.y, target.x - t.x);
    const wi = t.weapon;
    const dmg = wi ? wi.stats.damage : t.damage * w.player.stats.might * w.player.stats.mechanical;
    spawnProjectile(w, wi, t.x, t.y, Math.cos(t.angle) * 600, Math.sin(t.angle) * 600, {
      r: 5,
      damage: dmg,
      crit: wi ? wi.stats.crit : w.player.stats.crit,
      pierce: 0,
      life: 0.9,
      knockback: 15,
      color: '#adb5bd',
      slot: SLOT_TURRET,
    });
  }
}

function updateShield(w: World, wi: WeaponInstance): void {
  const p = w.player;
  const s = wi.stats;
  const reflect = wi.def.id === 'reflectiveBarrier';
  // block (or reflect) enemy bullets touching the shield
  const br = s.area * 0.85;
  for (const b of w.enemyProjectiles.items) {
    if (!b.active || b.reflected) continue;
    if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < br * br) {
      if (reflect) {
        b.vx = -b.vx * 1.3;
        b.vy = -b.vy * 1.3;
        b.reflected = true;
        b.life = 2;
      } else w.enemyProjectiles.release(b);
      emitFx(w, 'hit', b.x, b.y, 0, wi.def.color);
    }
  }
  if (wi.cd > 0) return;
  wi.cd = s.cooldown;
  const n = enemiesInRadius(w, p.x, p.y, s.area);
  const items = w.enemies.items;
  for (let i = 0; i < n; i++)
    damageEnemy(w, items[w.queryBuf[i]], s.damage, wi, s.crit, p.x, p.y, s.knockback, wi.def.status);
  emitFx(w, 'pulse', p.x, p.y, s.area, wi.def.color);
}
