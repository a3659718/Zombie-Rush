import { useEffect, useRef, useState } from 'react';
import { useStore } from '../app/store';
import { GameEngine } from '../game/GameEngine';
import { NO_META } from '../config/game.config';
import { mean, memoryMB, percentile } from '../game/core/PerformanceMonitor';
import { Header } from './CharacterSelect';
import { download } from '../utils/format';

export interface BenchResult {
  enemies: number;
  projectiles: number;
  durationS: number;
  frames: number;
  avgFps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  avgSimMs: number;
  avgRenderMs: number;
  peakEnemies: number;
  peakProjectiles: number;
  memoryMB: number | 'unavailable';
  userAgent: string;
  viewport: string;
  dpr: number;
  at: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Benchmark Mode: fixed seed, invulnerable player, constant enemy population.
 * All numbers come from real frame timings on this device.
 */
export function Benchmark({ onBack }: { onBack: () => void }) {
  const { save, t } = useStore();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [enemies, setEnemies] = useState(
    () => Number(new URLSearchParams(location.search).get('enemies')) || 300,
  );
  const [projectiles, setProjectiles] = useState(0);
  const [duration, setDuration] = useState(10);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<BenchResult[]>([]);
  const engineRef = useRef<GameEngine | null>(null);

  // timers of the run in progress: cleared on unmount and before a new run
  const timersRef = useRef<{ stop: () => void } | null>(null);

  useEffect(
    () => () => {
      timersRef.current?.stop();
      engineRef.current?.dispose();
    },
    [],
  );

  const run = () => {
    if (!wrap.current || !canvas.current) return;
    timersRef.current?.stop();
    engineRef.current?.dispose();
    setRunning(true);
    const engine = new GameEngine(
      wrap.current,
      canvas.current,
      {
        mode: 'classic',
        character: 'rookie',
        map: 'city',
        difficulty: 'normal',
        seed: 12345,
        meta: NO_META,
        benchmark: { enemies, projectiles },
      },
      { ...save.settings, quality: 'high', showFps: true },
      {},
    );
    engineRef.current = engine;
    engine.start();
    let peakE = 0;
    let peakP = 0;
    const warm = setTimeout(() => {
      engine.perf.record = [];
      engine.perf.recordSim = [];
      engine.perf.recordRender = [];
    }, 2000);
    const sample = setInterval(() => {
      peakE = Math.max(peakE, engine.session.world.enemies.active);
      peakP = Math.max(peakP, engine.session.world.projectiles.active);
    }, 250);
    const done = setTimeout(
      () => {
        timersRef.current = null;
        clearTimeout(warm);
        clearInterval(sample);
        const f = engine.perf.record ?? [];
        const mem = memoryMB();
        const res: BenchResult = {
          enemies,
          projectiles,
          durationS: duration,
          frames: f.length,
          avgFps: r2(1000 / Math.max(0.001, mean(f))),
          avgFrameMs: r2(mean(f)),
          p95FrameMs: r2(percentile(f, 95)),
          p99FrameMs: r2(percentile(f, 99)),
          avgSimMs: r2(mean(engine.perf.recordSim ?? [])),
          avgRenderMs: r2(mean(engine.perf.recordRender ?? [])),
          peakEnemies: peakE,
          peakProjectiles: peakP,
          memoryMB: mem ?? 'unavailable',
          userAgent: navigator.userAgent,
          viewport: `${innerWidth}x${innerHeight}`,
          dpr: engine.renderer.dpr,
          at: new Date().toISOString(),
        };
        engine.dispose();
        engineRef.current = null;
        setResults((r) => [...r, res]);
        setRunning(false);
        (window as unknown as { __ZR_BENCH__?: BenchResult[] }).__ZR_BENCH__ = [
          ...((window as unknown as { __ZR_BENCH__?: BenchResult[] }).__ZR_BENCH__ ?? []),
          res,
        ];
      },
      (duration + 2) * 1000,
    );
    timersRef.current = {
      stop: () => {
        clearTimeout(warm);
        clearInterval(sample);
        clearTimeout(done);
      },
    };
  };

  const csv = () => {
    const keys = Object.keys(results[0] ?? {}) as (keyof BenchResult)[];
    return [keys.join(','), ...results.map((r) => keys.map((k) => JSON.stringify(r[k])).join(','))].join(
      '\n',
    );
  };

  return (
    <div className="screen bench" data-testid="benchmark">
      <Header title={t('bench.title')} onBack={onBack} />
      <p className="hint">{t('bench.desc')}</p>
      <div className="seg wrap">
        <label>
          {t('bench.enemies')}{' '}
          <select value={enemies} onChange={(e) => setEnemies(+e.target.value)} disabled={running}>
            {[100, 300, 500, 1000].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          {t('bench.projectiles')}{' '}
          <select value={projectiles} onChange={(e) => setProjectiles(+e.target.value)} disabled={running}>
            {[0, 300, 800].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          {t('bench.duration')}{' '}
          <select value={duration} onChange={(e) => setDuration(+e.target.value)} disabled={running}>
            {[5, 10, 20, 30].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button className="btn primary small" onClick={run} disabled={running} data-testid="bench-run">
          {running ? t('bench.running') : t('bench.run')}
        </button>
      </div>
      <div className="bench-view" ref={wrap}>
        <canvas ref={canvas} className="game-canvas" />
      </div>
      {results.length > 0 && (
        <>
          <table className="bench-table" data-testid="bench-results">
            <thead>
              <tr>
                <th>{t('bench.enemies')}</th>
                <th>+Proj</th>
                <th>{t('bench.avgFps')}</th>
                <th>{t('bench.p95')}</th>
                <th>{t('bench.p99')}</th>
                <th>{t('bench.sim')}</th>
                <th>{t('bench.render')}</th>
                <th>{t('bench.memory')}</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.at}>
                  <td>{r.enemies}</td>
                  <td>{r.projectiles}</td>
                  <td>{r.avgFps}</td>
                  <td>{r.p95FrameMs} ms</td>
                  <td>{r.p99FrameMs} ms</td>
                  <td>{r.avgSimMs} ms</td>
                  <td>{r.avgRenderMs} ms</td>
                  <td>{r.memoryMB === 'unavailable' ? r.memoryMB : `${r.memoryMB} MB`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="seg">
            <button
              className="btn small"
              onClick={() => download('zr180-benchmark.json', JSON.stringify(results, null, 2))}
            >
              {t('bench.exportJson')}
            </button>
            <button className="btn small" onClick={() => download('zr180-benchmark.csv', csv(), 'text/csv')}>
              {t('bench.exportCsv')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
