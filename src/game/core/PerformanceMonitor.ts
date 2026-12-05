/** Rolling frame-time statistics (real measurements only). */
export class PerformanceMonitor {
  private frames: number[] = [];
  private simTimes: number[] = [];
  private renderTimes: number[] = [];
  private readonly window: number;
  fps = 0;
  lastFrame = 0;
  totalFrames = 0;
  /** Keep every frame (benchmark mode) */
  record: number[] | null = null;
  recordSim: number[] | null = null;
  recordRender: number[] | null = null;

  constructor(windowSize = 120) {
    this.window = windowSize;
  }

  push(frameMs: number, simMs: number, renderMs: number): void {
    this.frames.push(frameMs);
    this.simTimes.push(simMs);
    this.renderTimes.push(renderMs);
    if (this.frames.length > this.window) {
      this.frames.shift();
      this.simTimes.shift();
      this.renderTimes.shift();
    }
    this.record?.push(frameMs);
    this.recordSim?.push(simMs);
    this.recordRender?.push(renderMs);
    this.lastFrame = frameMs;
    this.totalFrames++;
    const avg = this.avgFrame;
    this.fps = avg > 0 ? 1000 / avg : 0;
  }

  get avgFrame(): number {
    return mean(this.frames);
  }
  get avgSim(): number {
    return mean(this.simTimes);
  }
  get avgRender(): number {
    return mean(this.renderTimes);
  }

  reset(): void {
    this.frames = [];
    this.simTimes = [];
    this.renderTimes = [];
  }
}

export function mean(a: number[]): number {
  if (a.length === 0) return 0;
  let s = 0;
  for (const v of a) s += v;
  return s / a.length;
}

export function percentile(a: number[], p: number): number {
  if (a.length === 0) return 0;
  const s = [...a].sort((x, y) => x - y);
  const idx = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1));
  return s[idx];
}

/** Best-effort memory reading. Returns null when the browser does not expose it. */
export function memoryMB(): number | null {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m ? Math.round((m.usedJSHeapSize / 1048576) * 10) / 10 : null;
}
