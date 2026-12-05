import { describe, expect, it } from 'vitest';
import { Rng, hashString } from '../../src/game/core/rng';
import { SpatialHashGrid } from '../../src/game/spatial/SpatialHashGrid';
import { Pool } from '../../src/game/pooling/Pool';
import { StateMachine, APP_TRANSITIONS, type AppState } from '../../src/game/core/StateMachine';
import { EventBus } from '../../src/game/core/EventBus';
import { percentile, mean } from '../../src/game/core/PerformanceMonitor';

describe('Rng', () => {
  it('is reproducible for the same seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('differs for different seeds and stays in [0,1)', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    let same = 0;
    for (let i = 0; i < 100; i++) {
      const x = a.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      if (x === b.next()) same++;
    }
    expect(same).toBeLessThan(5);
  });
  it('int is inclusive and weightedIndex respects zero weights', () => {
    const r = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
    for (let i = 0; i < 200; i++) expect(r.weightedIndex([0, 5, 0])).toBe(1);
    expect(r.weightedIndex([0, 0])).toBe(-1);
  });
  it('forks independent deterministic streams', () => {
    const a = new Rng(9).fork(1);
    const b = new Rng(9).fork(1);
    const c = new Rng(9).fork(2);
    const x = a.next();
    expect(b.next()).toBe(x);
    expect(c.next()).not.toBe(x);
  });
  it('hashString is stable', () => {
    expect(hashString('2026-12-05')).toBe(hashString('2026-12-05'));
    expect(hashString('a')).not.toBe(hashString('b'));
  });
});

describe('SpatialHashGrid', () => {
  it('returns exactly the items within the radius (matches brute force)', () => {
    const g = new SpatialHashGrid(64, 2000);
    const r = new Rng(3);
    const pts: [number, number][] = [];
    for (let i = 0; i < 2000; i++) {
      const p: [number, number] = [r.range(-3000, 3000), r.range(-3000, 3000)];
      pts.push(p);
      g.insert(i, p[0], p[1]);
    }
    const out = new Int32Array(2000);
    for (let q = 0; q < 50; q++) {
      const x = r.range(-3000, 3000);
      const y = r.range(-3000, 3000);
      const rad = r.range(10, 400);
      const n = g.query(x, y, rad, out);
      const got = [...out.slice(0, n)].sort((a, b) => a - b);
      const want = pts
        .map((p, i) => [p, i] as const)
        .filter(([p]) => (p[0] - x) ** 2 + (p[1] - y) ** 2 <= rad * rad)
        .map(([, i]) => i);
      expect(got).toEqual(want);
    }
  });
  it('clear empties the grid', () => {
    const g = new SpatialHashGrid(64, 10);
    g.insert(0, 1, 1);
    g.clear();
    expect(g.size).toBe(0);
    expect(g.query(1, 1, 50, new Int32Array(10))).toBe(0);
  });
});

describe('Pool', () => {
  const mk = () => new Pool(3, () => ({ active: false, poolIndex: -1, v: 0 }));
  it('acquires up to capacity then returns null', () => {
    const p = mk();
    expect(p.acquire()).not.toBeNull();
    expect(p.acquire()).not.toBeNull();
    expect(p.acquire()).not.toBeNull();
    expect(p.acquire()).toBeNull();
    expect(p.active).toBe(3);
    expect(p.peak).toBe(3);
  });
  it('release is idempotent and items are reused', () => {
    const p = mk();
    const a = p.acquire()!;
    p.release(a);
    p.release(a);
    expect(p.active).toBe(0);
    const b = p.acquire()!;
    expect(b).toBe(a);
    p.releaseAll();
    expect(p.active).toBe(0);
    expect(p.items.every((i) => !i.active)).toBe(true);
  });
});

describe('StateMachine', () => {
  it('allows legal and rejects illegal transitions', () => {
    const m = new StateMachine<AppState>('BOOT', APP_TRANSITIONS);
    expect(m.transition('PLAYING')).toBe(false);
    expect(m.state).toBe('BOOT');
    expect(m.transition('ASSET_LOADING')).toBe(true);
    expect(m.transition('MAIN_MENU')).toBe(true);
    expect(m.transition('COUNTDOWN')).toBe(true);
    expect(m.transition('PLAYING')).toBe(true);
    expect(m.transition('LEVEL_UP_SELECTION')).toBe(true);
    expect(m.transition('PLAYING')).toBe(true);
    expect(m.transition('MATCH_ENDED')).toBe(true);
    expect(m.transition('PLAYING')).toBe(false);
    expect(m.transition('RESULT_SCREEN')).toBe(true);
  });
  it('notifies subscribers', () => {
    const m = new StateMachine<AppState>('BOOT', APP_TRANSITIONS);
    const seen: string[] = [];
    const off = m.subscribe((to, from) => seen.push(`${from}>${to}`));
    m.transition('ASSET_LOADING');
    off();
    m.transition('MAIN_MENU');
    expect(seen).toEqual(['BOOT>ASSET_LOADING']);
  });
  it('every state has a path to ERROR or recovery', () => {
    for (const s of Object.keys(APP_TRANSITIONS) as AppState[]) {
      if (s === 'ERROR') continue;
      expect(APP_TRANSITIONS[s].includes('ERROR') || s === 'RECOVERY').toBe(true);
    }
  });
});

describe('EventBus', () => {
  it('delivers typed payloads and unsubscribes', () => {
    const bus = new EventBus();
    let lvl = 0;
    const off = bus.on('PLAYER_LEVEL_UP', (p) => (lvl = p.level));
    expect(bus.has('PLAYER_LEVEL_UP')).toBe(true);
    bus.emit('PLAYER_LEVEL_UP', { level: 4 });
    expect(lvl).toBe(4);
    off();
    bus.emit('PLAYER_LEVEL_UP', { level: 9 });
    expect(lvl).toBe(4);
    expect(bus.listenerCount()).toBe(0);
  });
});

describe('stats helpers', () => {
  it('mean and percentile', () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(mean([])).toBe(0);
    expect(percentile([10, 1, 2, 3, 4, 5, 6, 7, 8, 9], 90)).toBe(9);
  });
});

import { LocalAdapter } from '../../src/networking/NetworkAdapter';
describe('LocalAdapter', () => {
  it('loops inputs back per tick', () => {
    const a = new LocalAdapter();
    a.sendInput({ playerId: 'p1', tick: 1, moveX: 1, moveY: 0, skill: false });
    a.sendInput({ playerId: 'p1', tick: 2, moveX: 0, moveY: 1, skill: false });
    expect(a.inputsFor(1).map((i) => i.moveX)).toEqual([1]);
    expect(a.inputsFor(1)).toEqual([]);
    expect(a.inputsFor(2).length).toBe(1);
    expect(a.online).toBe(false);
  });
});
