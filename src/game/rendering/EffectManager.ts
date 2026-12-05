import type { FxRecord, World } from '../session/world';
import { FX_CAPACITY } from '../session/world';

/** Visual-only effects with hard caps. Never affects simulation. */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Num {
  x: number;
  y: number;
  life: number;
  value: number;
  crit: boolean;
  color: string;
}

export interface Shape {
  kind: 'bolt' | 'chain' | 'beam' | 'ring' | 'nova' | 'blink' | 'evolve' | 'levelup';
  x: number;
  y: number;
  x2: number;
  y2: number;
  r: number;
  life: number;
  max: number;
  color: string;
  seed: number;
}

export interface FxSettings {
  damageNumbers: boolean;
  screenShake: boolean;
  particleDensity: number; // 0..1
  flashIntensity: number; // 0..1
  reducedMotion: boolean;
}

export class EffectManager {
  particles: Particle[] = [];
  nums: Num[] = [];
  shapes: Shape[] = [];
  private freeP: Particle[] = [];
  private freeN: Num[] = [];
  private read = 0;
  shake = 0;
  flash = 0;
  flashColor = '#fff';
  maxParticles = 600;
  maxNums = 70;
  maxShapes = 120;

  constructor(public settings: FxSettings) {}

  reset(): void {
    this.particles.length = 0;
    this.nums.length = 0;
    this.shapes.length = 0;
    this.read = 0;
    this.shake = 0;
    this.flash = 0;
  }

  private particle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
  ): void {
    if (this.particles.length >= this.maxParticles * this.settings.particleDensity) return;
    const p = this.freeP.pop() ?? { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 0, size: 0, color: '' };
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = p.max = life;
    p.size = size;
    p.color = color;
    this.particles.push(p);
  }

  private shape(kind: Shape['kind'], f: FxRecord, life: number, r = f.value): void {
    if (this.shapes.length >= this.maxShapes) this.shapes.shift();
    this.shapes.push({
      kind,
      x: f.x,
      y: f.y,
      x2: f.x2,
      y2: f.y2,
      r,
      life,
      max: life,
      color: f.color || '#fff',
      seed: Math.random() * 1000,
    });
  }

  private burst(x: number, y: number, n: number, speed: number, color: string, size = 3, life = 0.45): void {
    const k = Math.round(n * this.settings.particleDensity);
    for (let i = 0; i < k; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), size, color);
    }
  }

  /** Consume new simulation fx records. Visual randomness uses Math.random (never sim RNG). */
  drain(w: World, onSound?: (f: FxRecord) => void): void {
    if (w.fxWrite - this.read > FX_CAPACITY) this.read = w.fxWrite - FX_CAPACITY;
    let dmgBudget = 25; // per-frame cap for new damage numbers
    for (; this.read < w.fxWrite; this.read++) {
      const f = w.fx[this.read % FX_CAPACITY];
      onSound?.(f);
      switch (f.type) {
        case 'dmg':
        case 'crit':
          if (this.settings.damageNumbers && dmgBudget-- > 0 && this.nums.length < this.maxNums) {
            const n = this.freeN.pop() ?? { x: 0, y: 0, life: 0, value: 0, crit: false, color: '' };
            n.x = f.x + (Math.random() - 0.5) * 12;
            n.y = f.y;
            n.life = 0.6;
            n.value = f.value;
            n.crit = f.type === 'crit';
            this.nums.push(n);
          }
          break;
        case 'death':
          this.burst(f.x, f.y, 6, 120, f.color, 4);
          this.burst(f.x, f.y, 3, 60, '#e9ecef', 5, 0.6);
          break;
        case 'bossDeath':
          this.burst(f.x, f.y, 60, 320, f.color, 7, 1.2);
          this.burst(f.x, f.y, 40, 200, '#ffd60a', 5, 1.4);
          this.addShake(18);
          this.addFlash(0.6, '#ffffff');
          this.shape('ring', f, 0.8, f.value * 4);
          break;
        case 'hit':
          this.burst(f.x, f.y, 2, 80, f.color || '#fff', 2, 0.2);
          break;
        case 'bolt':
          this.shape('bolt', f, 0.18);
          this.burst(f.x, f.y, 4, 120, f.color, 2, 0.3);
          break;
        case 'chain':
          this.shape('chain', f, 0.16);
          break;
        case 'beam':
          this.shape('beam', f, 0.22);
          break;
        case 'explosion':
          this.shape('ring', f, 0.35);
          this.burst(f.x, f.y, 14, f.value * 3, f.color || '#ff7b00', 4, 0.45);
          this.addShake(4);
          break;
        case 'pulse':
          this.shape('ring', f, 0.3);
          break;
        case 'nova':
          this.shape('nova', f, 0.5);
          this.addShake(6);
          break;
        case 'levelup':
          this.shape('levelup', f, 0.8, 60);
          break;
        case 'evolve':
          this.shape('evolve', f, 1.4, 160);
          this.burst(f.x, f.y, 50, 260, f.color, 5, 1.0);
          this.addFlash(0.5, f.color);
          break;
        case 'pickup':
          if (f.color === 'chest' || f.color === 'supply') this.burst(f.x, f.y, 20, 180, '#ffd60a', 4, 0.6);
          break;
        case 'spawn':
          this.shape('ring', f, 0.4);
          break;
        case 'heal':
          this.burst(f.x, f.y, 8, 70, '#80ffdb', 4, 0.6);
          break;
        case 'blink':
          this.shape('blink', f, 0.3);
          this.burst(f.x, f.y, 10, 100, '#adb5bd', 4, 0.4);
          break;
        case 'playerHit':
          this.addShake(5);
          this.addFlash(0.25, '#ff006e');
          break;
        default:
          break;
      }
    }
  }

  addShake(n: number): void {
    if (!this.settings.screenShake || this.settings.reducedMotion) return;
    this.shake = Math.min(20, this.shake + n);
  }

  addFlash(n: number, color: string): void {
    const v = n * this.settings.flashIntensity * (this.settings.reducedMotion ? 0.3 : 1);
    if (v <= 0) return;
    this.flash = Math.min(0.7, this.flash + v);
    this.flashColor = color;
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        this.freeP.push(p);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      n.life -= dt;
      n.y -= 40 * dt;
      if (n.life <= 0) {
        this.nums[i] = this.nums[this.nums.length - 1];
        this.nums.pop();
        this.freeN.push(n);
      }
    }
    for (let i = this.shapes.length - 1; i >= 0; i--) {
      const s = this.shapes[i];
      s.life -= dt;
      if (s.life <= 0) this.shapes.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt * 2.5);
  }
}
