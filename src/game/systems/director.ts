import { BOSSES, BOSS_BY_ID } from '../../config/bosses.config';
import { ENEMY_BY_ID } from '../../config/enemies.config';
import type { StageConfig } from '../../types/game';
import { TAU } from '../core/math';
import type { World } from '../session/world';
import { spawnEnemy } from './enemies';
import { pointBlocked } from './map';
import { queueBoss } from './boss';
import { spawnHazard } from './hazards';
import { spawnProjectile } from './projectiles';

/**
 * Horde Director: a spawn-budget system. Budget accrues per second from the current stage;
 * enemies are bought from the stage's weighted table while under the active cap.
 * Uses its own RNG stream so spawn sequences are reproducible for a seed.
 */
export function currentStage(w: World): StageConfig {
  const stages = w.balance.stages;
  let s = stages[0];
  for (const st of stages) if (w.time >= st.start) s = st;
  return s;
}

export function stageIndex(w: World): number {
  let idx = 0;
  w.balance.stages.forEach((st, i) => {
    if (w.time >= st.start) idx = i;
  });
  return idx;
}

function budgetRate(w: World, st: StageConfig): number {
  const diff = w.balance.difficulty[w.cfg.difficulty].spawn;
  let rate = st.budgetPerSec * diff;
  if (w.cfg.mode === 'endless' && w.time > w.balance.matchLength) {
    rate =
      w.balance.stages[Math.min(4, w.balance.stages.length - 1)].budgetPerSec *
      diff *
      (1 + (w.time - w.balance.matchLength) * w.balance.endless.budgetGrowth * 0.1);
  }
  if (w.cfg.mode === 'bossRush') rate = 1.2;
  if (w.cfg.mode === 'hardcore') rate *= 1.1;
  return rate;
}

function maxActive(w: World, st: StageConfig): number {
  if (w.cfg.mode === 'bossRush') return 30;
  if (w.cfg.mode === 'endless' && w.time > w.balance.matchLength)
    return Math.min(320, 240 + (w.time - w.balance.matchLength) * 0.3);
  // during the final boss fight normal enemies are capped lower to keep it readable
  return w.bosses.some((b) => b.boss && !b.boss.mini) ? Math.min(st.maxActive, 110) : st.maxActive;
}

/** Finds a legal spawn point on a ring around the player, outside the visible area. */
export function spawnPoint(w: World, angle?: number): { x: number; y: number } | null {
  const p = w.player;
  const R = w.balance.spawnRadius;
  for (let i = 0; i < 10; i++) {
    const a =
      angle !== undefined && i < 4 ? angle + (w.spawnRng.next() - 0.5) * 0.6 : w.spawnRng.next() * TAU;
    const r = R + w.spawnRng.next() * 80;
    const x = p.x + Math.cos(a) * r;
    const y = p.y + Math.sin(a) * r;
    if (!pointBlocked(w, x, y, 20)) return { x, y };
  }
  return null;
}

function pickEnemy(w: World, st: StageConfig): string | null {
  const ids = Object.keys(st.table);
  const bias = w.map.enemyBias ?? {};
  const weights = ids.map((id) => st.table[id] * (bias[id] ?? 1));
  const i = w.spawnRng.weightedIndex(weights);
  return i < 0 ? null : ids[i];
}

export function updateDirector(w: World, dt: number): void {
  if (w.cfg.benchmark) {
    benchmarkFill(w);
    return;
  }
  const st = currentStage(w);
  const cap = maxActive(w, st);
  w.enemyMaxActive = cap;
  w.budget = Math.min(w.budget + budgetRate(w, st) * dt, 60);

  let hordeAngle: number | undefined;
  if (st.horde && w.spawnRng.next() < 0.6) hordeAngle = Math.floor(w.time / 8) * 2.1; // wave direction rotates every 8s

  let guard = 0;
  while (w.budget > 0 && w.enemies.active - w.bosses.length < cap && guard++ < 20) {
    const id = pickEnemy(w, st);
    if (!id) break;
    const def = ENEMY_BY_ID[id];
    if (def.cost > w.budget) break;
    const pt = spawnPoint(w, hordeAngle);
    if (!pt) break;
    const elite = w.spawnRng.next() < st.eliteChance * (w.mods.enemyHp > 1 ? 2 : 1);
    if (!spawnEnemy(w, def, pt.x, pt.y, elite)) break;
    w.budget -= def.cost;
  }

  scheduleBosses(w);
  mapHazards(w, dt);
}

function scheduleBosses(w: World): void {
  const b = w.balance;
  const mode = w.cfg.mode;
  if (mode === 'bossRush') {
    if (
      w.bosses.length === 0 &&
      !w.pendingBoss &&
      w.bossRushIndex < b.bossRush.count &&
      w.time >= b.bossRush.firstAt
    ) {
      const order = [w.map.boss, ...BOSSES.map((x) => x.id).filter((id) => id !== w.map.boss)];
      const id = order[w.bossRushIndex % order.length];
      queueBoss(w, BOSS_BY_ID[id], false, 0.5 + 0.25 * w.bossRushIndex);
    }
    return;
  }
  if (!w.miniBossSpawned && w.time >= b.miniBossAt - 2.5) {
    w.miniBossSpawned = true;
    queueBoss(w, BOSS_BY_ID[w.map.miniBoss], true);
  }
  // wait until any pending (mini) boss has spawned: queueBoss ignores calls while one is pending
  if (!w.finalBossSpawned && !w.pendingBoss && w.time >= b.bossAt - 2.5) {
    w.finalBossSpawned = true;
    queueBoss(w, BOSS_BY_ID[w.map.boss], false);
    w.nextEndlessBoss = b.bossAt + b.endless.bossEvery;
  }
  if (mode === 'endless' && w.finalBossSpawned && w.time >= w.nextEndlessBoss - 2.5 && !w.pendingBoss) {
    const k = Math.floor((w.nextEndlessBoss - b.bossAt) / b.endless.bossEvery);
    const id = BOSSES[k % BOSSES.length].id;
    queueBoss(w, BOSS_BY_ID[id], false, 1 + k * 0.5);
    w.nextEndlessBoss += b.endless.bossEvery;
  }
}

function mapHazards(w: World, dt: number): void {
  const hz = w.map.hazard;
  if (!hz || w.time < hz.from) return;
  w.hazardT -= dt;
  if (w.hazardT > 0) return;
  w.hazardT = hz.every;
  const p = w.player;
  w.bus.emit('HAZARD_WARNING', { kind: hz.kind });
  if (hz.kind === 'laser') {
    const a = w.eventRng.next() * Math.PI;
    const L = 900;
    const ox = p.x + w.eventRng.range(-80, 80);
    const oy = p.y + w.eventRng.range(-80, 80);
    spawnHazard(w, {
      kind: 'laser',
      owner: 'neutral',
      x: ox - Math.cos(a) * L,
      y: oy - Math.sin(a) * L,
      r: hz.radius,
      delay: 1.4,
      life: 0.4,
      damage: hz.damage,
      source: 'labLaser',
      once: true,
      line: { x2: ox + Math.cos(a) * L, y2: oy + Math.sin(a) * L },
    });
    return;
  }
  for (let i = 0; i < 3; i++) {
    const a = w.eventRng.next() * TAU;
    const r = i === 0 ? w.eventRng.range(0, 60) : w.eventRng.range(120, 320);
    spawnHazard(w, {
      kind: hz.kind,
      owner: 'neutral',
      x: p.x + Math.cos(a) * r,
      y: p.y + Math.sin(a) * r,
      r: hz.radius,
      delay: 1.3,
      life: hz.kind === 'meteor' ? 0.4 : 4,
      damage: hz.damage,
      source: w.map.id + 'Hazard',
      once: hz.kind === 'meteor',
      slow: hz.kind === 'ice' ? 0.5 : 1,
    });
  }
}

/** Benchmark mode: keep a constant population around the player. */
function benchmarkFill(w: World): void {
  const target = w.cfg.benchmark?.enemies ?? 0;
  const defs = ['walker', 'runner', 'crawler', 'tank', 'spitter', 'shieldZombie'];
  let guard = 0;
  while (w.enemies.active < target && guard++ < 200) {
    const a = w.spawnRng.next() * TAU;
    const r = 220 + w.spawnRng.next() * 520;
    const def = ENEMY_BY_ID[defs[w.spawnRng.int(0, defs.length - 1)]];
    const e = spawnEnemy(w, def, w.player.x + Math.cos(a) * r, w.player.y + Math.sin(a) * r);
    if (!e) break;
    e.hp = e.maxHp = 1e9; // stays alive: we measure steady-state cost
  }
  // optional extra projectile load (long-lived piercing bullets)
  const projTarget = w.cfg.benchmark?.projectiles ?? 0;
  guard = 0;
  while (w.projectiles.active < projTarget && guard++ < 200) {
    const a = w.spawnRng.next() * TAU;
    if (
      !spawnProjectile(w, null, w.player.x, w.player.y, Math.cos(a) * 300, Math.sin(a) * 300, {
        r: 5,
        damage: 1,
        crit: 0,
        pierce: 999,
        life: 2.5,
        knockback: 0,
        color: '#ffd166',
        slot: 6,
      })
    )
      break;
  }
}
