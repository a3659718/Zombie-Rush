import type { PlayerInput } from './PlayerInput';

export type JoystickMode = 'floating' | 'fixed';

/**
 * Unifies keyboard and touch/pointer into a single PlayerInput. Keyboard and touch never
 * use different game logic: both just produce a move vector + skill edge.
 */
export class InputManager {
  private keys = new Set<string>();
  private skillQueued = false;
  private pointerId: number | null = null;
  private baseX = 0;
  private baseY = 0;
  private joyX = 0;
  private joyY = 0;
  private readonly radius = 56;
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  private disposers: (() => void)[] = [];
  enabled = true;
  /** Externally injected input (tests / automation). */
  override: PlayerInput | null = null;
  onPauseKey?: () => void;
  onMuteKey?: () => void;
  onNumberKey?: (n: number) => void;

  constructor(
    private readonly surface: HTMLElement,
    public mode: JoystickMode = 'floating',
  ) {
    this.base = document.createElement('div');
    this.base.className = 'joy-base';
    this.knob = document.createElement('div');
    this.knob.className = 'joy-knob';
    this.base.appendChild(this.knob);
    surface.appendChild(this.base);
    this.applyMode();

    const on = <K extends keyof WindowEventMap>(
      t: EventTarget,
      type: K | string,
      fn: (e: never) => void,
      opts?: AddEventListenerOptions,
    ) => {
      t.addEventListener(type, fn as EventListener, opts);
      this.disposers.push(() => t.removeEventListener(type, fn as EventListener, opts));
    };
    on(window, 'keydown', (e: KeyboardEvent) => this.keyDown(e));
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.code));
    on(window, 'blur', () => this.reset());
    on(surface, 'pointerdown', (e: PointerEvent) => this.pointerDown(e), { passive: false });
    on(surface, 'pointermove', (e: PointerEvent) => this.pointerMove(e), { passive: false });
    on(surface, 'pointerup', (e: PointerEvent) => this.pointerUp(e));
    on(surface, 'pointercancel', (e: PointerEvent) => this.pointerUp(e));
    on(surface, 'lostpointercapture', (e: PointerEvent) => this.pointerUp(e));
    // prevent page scroll / pinch zoom while playing, but let modals (level-up, pause, result)
    // scroll their own content on small screens
    on(
      surface,
      'touchmove',
      (e: TouchEvent) => {
        if ((e.target as HTMLElement | null)?.closest?.('.modal')) return;
        e.preventDefault();
      },
      { passive: false },
    );
    on(surface, 'contextmenu', (e: Event) => e.preventDefault());
  }

  setMode(m: JoystickMode): void {
    this.mode = m;
    this.applyMode();
  }

  private applyMode(): void {
    this.base.classList.toggle('fixed', this.mode === 'fixed');
    this.base.style.display = this.mode === 'fixed' ? 'block' : 'none';
    if (this.mode === 'fixed') {
      this.base.style.left = '';
      this.base.style.top = '';
    }
  }

  private keyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    // Space / Enter on a focused button activate that button (keyboard accessibility),
    // they must not be swallowed or also trigger the skill
    if ((e.code === 'Space' || e.code === 'Enter') && (tag === 'BUTTON' || tag === 'A')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'Space') this.skillQueued = true;
    if (e.code === 'Escape' || e.code === 'KeyP') this.onPauseKey?.();
    if (e.code === 'KeyM') this.onMuteKey?.();
    if (e.code === 'Digit1' || e.code === 'Numpad1') this.onNumberKey?.(1);
    if (e.code === 'Digit2' || e.code === 'Numpad2') this.onNumberKey?.(2);
    if (e.code === 'Digit3' || e.code === 'Numpad3') this.onNumberKey?.(3);
  }

  private pointerDown(e: PointerEvent): void {
    if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if ((e.target as HTMLElement).closest('button, .no-joy')) return;
    if (this.pointerId !== null) return; // multi-touch: first finger drives movement
    e.preventDefault();
    this.pointerId = e.pointerId;
    try {
      this.surface.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const rect = this.surface.getBoundingClientRect();
    if (this.mode === 'floating') {
      this.baseX = e.clientX - rect.left;
      this.baseY = e.clientY - rect.top;
      this.base.style.left = `${this.baseX}px`;
      this.base.style.top = `${this.baseY}px`;
      this.base.style.display = 'block';
    } else {
      const br = this.base.getBoundingClientRect();
      this.baseX = br.left + br.width / 2 - rect.left;
      this.baseY = br.top + br.height / 2 - rect.top;
    }
    this.pointerMove(e);
  }

  private pointerMove(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const rect = this.surface.getBoundingClientRect();
    let dx = e.clientX - rect.left - this.baseX;
    let dy = e.clientY - rect.top - this.baseY;
    const len = Math.hypot(dx, dy);
    if (len > this.radius) {
      dx = (dx / len) * this.radius;
      dy = (dy / len) * this.radius;
    }
    const dead = 6;
    this.joyX = len < dead ? 0 : dx / this.radius;
    this.joyY = len < dead ? 0 : dy / this.radius;
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  private pointerUp(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.joyX = 0;
    this.joyY = 0;
    this.knob.style.transform = 'translate(0px, 0px)';
    if (this.mode === 'floating') this.base.style.display = 'none';
  }

  /** Clears all held input (focus lost, pause, app switch). */
  reset(): void {
    this.keys.clear();
    this.pointerId = null;
    this.joyX = 0;
    this.joyY = 0;
    this.skillQueued = false;
    this.knob.style.transform = 'translate(0px, 0px)';
    if (this.mode === 'floating') this.base.style.display = 'none';
  }

  triggerSkill(): void {
    this.skillQueued = true;
  }

  get touching(): boolean {
    return this.pointerId !== null;
  }

  /** Read and consume the current input for one simulation step. */
  poll(out: PlayerInput): PlayerInput {
    if (this.override) {
      out.moveX = this.override.moveX;
      out.moveY = this.override.moveY;
      out.skill = this.override.skill || this.skillQueued;
      this.skillQueued = false;
      return out;
    }
    let x = 0;
    let y = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    if (x === 0 && y === 0) {
      x = this.joyX;
      y = this.joyY;
    }
    out.moveX = x;
    out.moveY = y;
    out.skill = this.skillQueued;
    this.skillQueued = false;
    return out;
  }

  dispose(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
    this.base.remove();
  }
}
