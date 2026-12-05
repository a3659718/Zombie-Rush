import type { MapDef } from '../../types/game';
import { Rng } from '../core/rng';
import { clamp } from '../core/math';
import type { Obstacle, World } from '../session/world';

const OB_CELL = 160;

function cellKey(cx: number, cy: number): number {
  return (cx + 1024) * 4096 + (cy + 1024);
}

/** Generates deterministic obstacles for a map, keeping the spawn center clear. */
export function generateObstacles(
  map: MapDef,
  seed: number,
): { list: Obstacle[]; grid: Map<number, Obstacle[]> } {
  const rng = new Rng(seed ^ 0x51ed);
  const list: Obstacle[] = [];
  let guard = 0;
  while (list.length < map.obstacleCount && guard++ < map.obstacleCount * 20) {
    const r = rng.range(26, 60);
    const x = rng.range(-map.size + 120, map.size - 120);
    const y = rng.range(-map.size + 120, map.size - 120);
    if (x * x + y * y < 260 * 260) continue;
    if (list.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + r + 90) ** 2)) continue;
    list.push({ x, y, r, seed: rng.int(0, 1e9) });
  }
  const grid = new Map<number, Obstacle[]>();
  for (const o of list) {
    const pad = o.r + 56;
    const minX = Math.floor((o.x - pad) / OB_CELL);
    const maxX = Math.floor((o.x + pad) / OB_CELL);
    const minY = Math.floor((o.y - pad) / OB_CELL);
    const maxY = Math.floor((o.y + pad) / OB_CELL);
    for (let cx = minX; cx <= maxX; cx++)
      for (let cy = minY; cy <= maxY; cy++) {
        const k = cellKey(cx, cy);
        let arr = grid.get(k);
        if (!arr) grid.set(k, (arr = []));
        arr.push(o);
      }
  }
  return { list, grid };
}

/** Pushes a circle body out of overlapping obstacles. */
export function resolveObstacles(w: World, body: { x: number; y: number }, r: number): void {
  const arr = w.obstacleGrid.get(cellKey(Math.floor(body.x / OB_CELL), Math.floor(body.y / OB_CELL)));
  if (!arr) return;
  for (const o of arr) {
    const dx = body.x - o.x;
    const dy = body.y - o.y;
    const rr = o.r + r;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr) {
      const d = Math.sqrt(d2) || 0.01;
      body.x = o.x + (dx / d) * rr;
      body.y = o.y + (dy / d) * rr;
    }
  }
}

export function pointBlocked(w: World, x: number, y: number, r: number): boolean {
  const s = w.map.size;
  if (x < -s + r || x > s - r || y < -s + r || y > s - r) return true;
  const arr = w.obstacleGrid.get(cellKey(Math.floor(x / OB_CELL), Math.floor(y / OB_CELL)));
  if (!arr) return false;
  return arr.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + r) ** 2);
}

export function clampToArena(w: World, body: { x: number; y: number }, r: number): void {
  const s = w.map.size;
  body.x = clamp(body.x, -s + r, s - r);
  body.y = clamp(body.y, -s + r, s - r);
}
