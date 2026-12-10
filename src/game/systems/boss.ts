import { BOSS_BY_ID } from '../../config/bosses.config';
import { ENEMY_BY_ID } from '../../config/enemies.config';
import type { BossDef } from '../../types/game';
import { TAU } from '../core/math';
import { emitFx, type BossState, type Enemy, type World } from '../session/world';
import { damagePlayer } from './combat';
import { spawnEnemy, summonAround } from './enemies';
import { spawnEnemyProjectile } from './projectiles';
import { spawnHazard } from './hazards';
import { pointBlocked, resolveObstacles, clampToArena } from './map';

const BOSS_WARNING_TIME = 2.5;

/** Schedules a boss: a warning banner is shown for a few seconds before it actually spawns. */
export function queueBoss(w: World, def: BossDef, mini: boolean, hpMult = 1): void {
  if (w.pendingBoss) return;
  w.pendingBoss = { def, mini, hpMult };
  w.bossWarnT = BOSS_WARNING_TIME;
  w.bus.emit('BOSS_WARNING', { id: def.id, mini });
}

function spawnBossNow(w: World): void {
  const pb = w.pendingBoss;
  if (!pb) return;
  w.pendingBoss = null;
  const p = w.player;
  // spawn at a legal spot ~430px from the player
  let x = p.x;
  let y = p.y - 430;
  for (let i = 0; i < 16; i++) {
    const a = w.spawnRng.next() * TAU;
    const cx = p.x + Math.cos(a) * 430;
    const cy = p.y + Math.sin(a) * 430;
    if (!pointBlocked(w, cx, cy, pb.def.radius)) {
      x = cx;
      y = cy;
      break;
    }
  }
  const e = spawnEnemy(w, ENEMY_BY_ID.tank, x, y);
  if (!e) return;
  const diff = w.balance.difficulty[w.cfg.difficulty];
  e.r = pb.mini ? pb.def.radius * 0.8 : pb.def.radius;
  e.maxHp = e.hp =
    pb.def.hp *
    pb.hpMult *
    diff.hp *
    (pb.mini ? w.balance.miniBossHpMult : 1) *
    (w.cfg.mode === 'hardcore' ? 1.15 : 1);
  e.speed = pb.def.speed;
  e.damage = pb.def.contactDamage;
  e.elite = false;
  e.affix = null;
  const st: BossState = {
    def: pb.def,
    mini: pb.mini,
    phase: 0,
    mode: 'intro',
    t: 1.2,
    pattern: null,
    patternIndex: 0,
    aimX: 0,
    aimY: 0,
    aimAngle: 0,
    wavesLeft: 0,
    chargeLeft: 0,
    zoneTargets: [],
  };
  e.boss = st;
  w.bosses.push(e);
  emitFx(w, 'spawn', x, y, e.r * 2, pb.def.color);
  w.bus.emit('BOSS_SPAWNED', { id: pb.def.id, mini: pb.mini });
}

export function updateBossQueue(w: World, dt: number): void {
  if (!w.pendingBoss) return;
  w.bossWarnT -= dt;
  if (w.bossWarnT <= 0) spawnBossNow(w);
}

function phaseFor(def: BossDef, hpFrac: number): number {
  let idx = 0;
  for (let i = 0; i < def.phases.length; i++) if (hpFrac <= def.phases[i].hpThreshold) idx = i;
  return idx;
}

/** Boss finite state machine: intro -> chase -> telegraph -> attack -> recovery -> (transition) ... */
export function updateBosses(w: World, dt: number): void {
  const p = w.player;
  for (const e of w.bosses) {
    const b = e.boss;
    if (!b || !e.active) continue;
    e.px = e.x;
    e.py = e.y;
    if (e.flash > 0) e.flash -= dt;
    if (e.atkT > 0) e.atkT -= dt;
    if (e.burnT > 0) {
      e.burnT -= dt;
      // DoT never finishes a boss (a hit must land); count only the damage actually dealt
      const bd = Math.min(e.burnDps * dt * 0.5, Math.max(0, e.hp - 1));
      e.hp -= bd;
      w.stats.damageDealt += bd;
      if (e.burnSrc) e.burnSrc.damage += bd;
    }
    if (e.slowT > 0) e.slowT -= dt;
    else e.slowF = 1;
    const def = b.def;
    const ph = def.phases[b.phase];
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    b.t -= dt;

    // phase transition check (not on mini bosses: they only use phase 1)
    if (!b.mini && b.mode !== 'transition' && b.mode !== 'intro') {
      const target = phaseFor(def, e.hp / e.maxHp);
      if (target > b.phase) {
        b.phase = target;
        b.mode = 'transition';
        b.t = 1.4;
        emitFx(w, 'pulse', e.x, e.y, e.r * 3, def.accent);
        w.bus.emit('BOSS_PHASE_CHANGED', { id: def.id, phase: b.phase + 1 });
        // clear the board a bit: transition pulse knocks back nearby enemies is visual only
        continue;
      }
    }

    let moveSpeed = 0;
    switch (b.mode) {
      case 'intro':
      case 'transition':
        if (b.t <= 0) {
          b.mode = 'chase';
          b.t = 1.2;
        }
        break;
      case 'chase':
        moveSpeed = e.speed * ph.speedMult * e.slowF;
        if (b.t <= 0) startTelegraph(w, e, b);
        break;
      case 'telegraph':
        moveSpeed = e.speed * 0.15;
        if (b.pattern?.kind === 'charge') moveSpeed = 0;
        if (b.t <= 0) startAttack(w, e, b);
        break;
      case 'attack':
        if (runAttack(w, e, b, dt)) {
          b.mode = 'recovery';
          b.t = def.recovery * ph.recoveryMult;
        }
        break;
      case 'recovery':
        moveSpeed = e.speed * 0.6 * ph.speedMult;
        if (b.t <= 0) {
          b.mode = 'chase';
          b.t = 0.8;
        }
        break;
      case 'defeated':
        break;
    }
    if (moveSpeed > 0) {
      e.x += (dx / dist) * moveSpeed * dt;
      e.y += (dy / dist) * moveSpeed * dt;
    }
    clampToArena(w, e, e.r);
    if (b.mode !== 'attack') resolveObstacles(w, e, e.r);
    if (dist < e.r + p.r && e.atkT <= 0 && b.mode !== 'intro') {
      damagePlayer(
        w,
        b.mode === 'attack' && b.pattern?.kind === 'charge' ? b.pattern.damage : e.damage,
        def.id,
      );
      e.atkT = 0.8;
    }
  }
}

function startTelegraph(w: World, e: Enemy, b: BossState): void {
  const ph = b.def.phases[b.phase];
  const pats = ph.patterns;
  b.pattern = pats[b.patternIndex % pats.length];
  b.patternIndex++;
  b.mode = 'telegraph';
  const p = w.player;
  b.aimX = p.x;
  b.aimY = p.y;
  b.aimAngle = Math.atan2(p.y - e.y, p.x - e.x);
  let tel = b.def.telegraph;
  const pat = b.pattern;
  if (pat.kind === 'zones') {
    b.zoneTargets = [];
    for (let i = 0; i < pat.count; i++) {
      const a = w.rng.next() * TAU;
      const r = i === 0 ? 0 : w.rng.range(60, 260);
      const x = p.x + Math.cos(a) * r;
      const y = p.y + Math.sin(a) * r;
      b.zoneTargets.push({ x, y });
      // zones are shown as warning circles during the telegraph
      spawnHazard(w, {
        kind: pat.zone,
        owner: 'enemy',
        x,
        y,
        r: pat.radius,
        delay: tel + 0.3,
        life: pat.linger,
        damage: pat.damage * 0.5,
        source: b.def.id,
        slow: pat.zone === 'ice' ? 0.55 : 1,
      });
    }
    tel += 0.3;
  }
  if (pat.kind === 'laser') {
    // rotate > 0: a sweeping laser, i.e. follow-up volleys each turned by `rotate` radians.
    // Every volley is telegraphed by its own warning line before it fires.
    const volleys = pat.rotate > 0 ? 3 : 1;
    for (let v = 0; v < volleys; v++)
      for (let i = 0; i < pat.beams; i++) {
        const a = b.aimAngle + (i / pat.beams) * TAU + v * pat.rotate;
        spawnHazard(w, {
          kind: 'laser',
          owner: 'enemy',
          x: e.x,
          y: e.y,
          r: 18,
          delay: tel + 0.4 + v * 0.45,
          life: 0.35,
          damage: pat.damage,
          source: b.def.id,
          once: true,
          line: { x2: e.x + Math.cos(a) * pat.length, y2: e.y + Math.sin(a) * pat.length },
        });
      }
    tel += 0.4;
  }
  b.t = tel;
  w.bus.emit('BOSS_TELEGRAPH', { id: b.def.id, pattern: pat.kind });
}

function startAttack(w: World, e: Enemy, b: BossState): void {
  const pat = b.pattern;
  if (!pat) return;
  b.mode = 'attack';
  b.t = 0;
  switch (pat.kind) {
    case 'ring':
      b.wavesLeft = pat.waves;
      break;
    case 'charge':
      b.chargeLeft = pat.distance;
      break;
    case 'summon':
      summonAround(w, pat.enemy, pat.count, e.x, e.y, e.r + 40);
      break;
    case 'fan': {
      for (let i = 0; i < pat.bullets; i++) {
        const a = b.aimAngle + (pat.bullets === 1 ? 0 : (i / (pat.bullets - 1) - 0.5) * pat.arc);
        spawnEnemyProjectile(
          w,
          e.x,
          e.y,
          Math.cos(a) * pat.speed,
          Math.sin(a) * pat.speed,
          pat.damage,
          9,
          b.def.id,
        );
      }
      break;
    }
    default:
      break;
  }
}

/** Returns true when the attack finished. */
function runAttack(w: World, e: Enemy, b: BossState, dt: number): boolean {
  const pat = b.pattern;
  if (!pat) return true;
  switch (pat.kind) {
    case 'ring': {
      b.t -= dt;
      if (b.t <= 0 && b.wavesLeft > 0) {
        const offset = b.wavesLeft % 2 === 0 ? 0 : Math.PI / pat.bullets;
        for (let i = 0; i < pat.bullets; i++) {
          const a = offset + (i / pat.bullets) * TAU;
          spawnEnemyProjectile(
            w,
            e.x,
            e.y,
            Math.cos(a) * pat.speed,
            Math.sin(a) * pat.speed,
            pat.damage,
            9,
            b.def.id,
          );
        }
        b.wavesLeft--;
        b.t = 0.45;
      }
      return b.wavesLeft <= 0;
    }
    case 'charge': {
      const step = pat.speed * dt;
      e.x += Math.cos(b.aimAngle) * step;
      e.y += Math.sin(b.aimAngle) * step;
      b.chargeLeft -= step;
      const s = w.map.size - e.r;
      const hitWall = Math.abs(e.x) > s || Math.abs(e.y) > s;
      return b.chargeLeft <= 0 || hitWall;
    }
    default:
      return true;
  }
}

export function bossForMap(mapBoss: string): BossDef {
  return BOSS_BY_ID[mapBoss] ?? BOSS_BY_ID.mutantKing;
}
