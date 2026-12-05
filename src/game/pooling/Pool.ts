/**
 * Fixed-capacity object pool. Items are allocated once up front; `acquire` returns null when
 * exhausted (callers degrade gracefully instead of allocating).
 */
export interface Poolable {
  active: boolean;
  poolIndex: number;
}

export class Pool<T extends Poolable> {
  readonly items: T[];
  private readonly free: number[];
  private activeCount = 0;
  peak = 0;

  constructor(
    readonly capacity: number,
    factory: (index: number) => T,
  ) {
    this.items = new Array(capacity);
    this.free = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      const it = factory(i);
      it.active = false;
      it.poolIndex = i;
      this.items[i] = it;
      this.free[i] = capacity - 1 - i;
    }
  }

  get active(): number {
    return this.activeCount;
  }

  acquire(): T | null {
    const idx = this.free.pop();
    if (idx === undefined) return null;
    const it = this.items[idx];
    it.active = true;
    this.activeCount++;
    if (this.activeCount > this.peak) this.peak = this.activeCount;
    return it;
  }

  release(it: T): void {
    if (!it.active) return; // double-release guard
    it.active = false;
    this.activeCount--;
    this.free.push(it.poolIndex);
  }

  releaseAll(): void {
    for (const it of this.items) if (it.active) this.release(it);
  }
}
