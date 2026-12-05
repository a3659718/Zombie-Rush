/**
 * Spatial hash grid storing integer ids (pool indices) in a bucketed linked list.
 * Rebuilt each tick (clear + insert is O(N)); queries touch only nearby cells.
 * Hash collisions are harmless: callers always do an exact distance test.
 */
export class SpatialHashGrid {
  readonly cellSize: number;
  private readonly inv: number;
  private readonly bucketCount: number;
  private readonly mask: number;
  private readonly head: Int32Array;
  private readonly next: Int32Array;
  private readonly xs: Float32Array;
  private readonly ys: Float32Array;
  private count = 0;
  queries = 0;

  constructor(cellSize: number, capacity: number, bucketPow2 = 12) {
    this.cellSize = cellSize;
    this.inv = 1 / cellSize;
    this.bucketCount = 1 << bucketPow2;
    this.mask = this.bucketCount - 1;
    this.head = new Int32Array(this.bucketCount).fill(-1);
    this.next = new Int32Array(capacity).fill(-1);
    this.xs = new Float32Array(capacity);
    this.ys = new Float32Array(capacity);
  }

  private hash(cx: number, cy: number): number {
    return (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) & this.mask;
  }

  clear(): void {
    this.head.fill(-1);
    this.count = 0;
  }

  get size(): number {
    return this.count;
  }

  get buckets(): number {
    return this.bucketCount;
  }

  /** Number of buckets currently holding at least one item (debug). */
  usedBuckets(): number {
    let n = 0;
    for (let i = 0; i < this.bucketCount; i++) if (this.head[i] !== -1) n++;
    return n;
  }

  insert(id: number, x: number, y: number): void {
    const b = this.hash(Math.floor(x * this.inv), Math.floor(y * this.inv));
    this.next[id] = this.head[b];
    this.head[b] = id;
    this.xs[id] = x;
    this.ys[id] = y;
    this.count++;
  }

  /**
   * Writes ids of items whose stored position is within `r` (+ cell slop handled by caller) into `out`.
   * Returns count written (bounded by out.length).
   */
  query(x: number, y: number, r: number, out: Int32Array): number {
    this.queries++;
    const inv = this.inv;
    const minX = Math.floor((x - r) * inv);
    const maxX = Math.floor((x + r) * inv);
    const minY = Math.floor((y - r) * inv);
    const maxY = Math.floor((y + r) * inv);
    const r2 = r * r;
    let n = 0;
    const cells = (maxX - minX + 1) * (maxY - minY + 1);
    // When the area covers more cells than buckets, visit each bucket once.
    if (cells >= this.bucketCount) {
      for (let b = 0; b < this.bucketCount; b++) {
        for (let id = this.head[b]; id !== -1; id = this.next[id]) {
          const dx = this.xs[id] - x;
          const dy = this.ys[id] - y;
          if (dx * dx + dy * dy <= r2) {
            if (n >= out.length) return n;
            out[n++] = id;
          }
        }
      }
      return n;
    }
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const b = this.hash(cx, cy);
        for (let id = this.head[b]; id !== -1; id = this.next[id]) {
          const xx = this.xs[id];
          const yy = this.ys[id];
          // reject collisions from other cells mapped into the same bucket
          if (Math.floor(xx * inv) !== cx || Math.floor(yy * inv) !== cy) continue;
          const dx = xx - x;
          const dy = yy - y;
          if (dx * dx + dy * dy <= r2) {
            if (n >= out.length) return n;
            out[n++] = id;
          }
        }
      }
    }
    return n;
  }
}
