import { GAME } from '../../config/game.config';
import { TAU } from '../core/math';
import type { GameSession } from '../session/GameSession';
import type { Enemy, World } from '../session/world';
import { EffectManager, type FxSettings } from './EffectManager';
import { drawBoss, drawGem, drawGlowDot, drawHero, drawZombie, type Sprite } from './sprites';

export type QualityLevel = 'low' | 'medium' | 'high';

const RECT_MAPS = new Set(['city', 'lab', 'space']);

/**
 * Canvas 2D renderer. Reads the World (never mutates it), interpolates positions between
 * fixed simulation steps, culls off-screen objects and draws danger telegraphs on top.
 */
export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  readonly fx: EffectManager;
  cssW = 1;
  cssH = 1;
  dpr = 1;
  zoom = 1;
  quality: QualityLevel = 'high';
  private sprites = new Map<string, Sprite>();
  private spriteScale = 0;
  camX = 0;
  camY = 0;
  drawCalls = 0;
  time = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    fxSettings: FxSettings,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    this.fx = new EffectManager(fxSettings);
  }

  setQuality(q: QualityLevel): void {
    this.quality = q;
    this.fx.maxParticles = q === 'low' ? 150 : q === 'medium' ? 380 : 700;
    this.fx.maxNums = q === 'low' ? 30 : 70;
    this.resize(this.cssW, this.cssH);
  }

  resize(cssW: number, cssH: number): void {
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    const devDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const cap = this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.5 : 2;
    this.dpr = Math.min(devDpr, cap);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    // equal visible area on every aspect ratio (fair difficulty); clamp extreme aspects
    const aspect = Math.min(GAME.maxAspect, Math.max(GAME.minAspect, this.cssW / this.cssH));
    const viewW = Math.sqrt(GAME.viewArea * aspect);
    this.zoom = Math.max(this.cssW / viewW, this.cssH / (viewW / aspect)) * 0.999;
    const s = Math.round(this.zoom * this.dpr * 4) / 4;
    if (s !== this.spriteScale) {
      this.spriteScale = s;
      this.sprites.clear();
    }
  }

  private sprite(key: string, make: (scale: number) => Sprite): Sprite {
    let s = this.sprites.get(key);
    if (!s) {
      s = make(this.spriteScale);
      this.sprites.set(key, s);
    }
    return s;
  }

  private mirrored(key: string, base: Sprite): Sprite {
    return this.sprite(key + ':L', () => {
      const c =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(base.w, base.h)
          : document.createElement('canvas');
      c.width = base.w;
      c.height = base.h;
      const ctx = c.getContext('2d') as CanvasRenderingContext2D;
      ctx.translate(base.w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(base.canvas as CanvasImageSource, 0, 0);
      return { canvas: c, w: base.w, h: base.h };
    });
  }

  private enemySprite(e: Enemy, flash: boolean): Sprite {
    const def = e.def;
    const left = Math.cos(e.facing) < 0;
    if (e.boss) {
      const k = `boss:${e.boss.def.id}:${e.r}:${flash ? 1 : 0}`;
      const b = this.sprite(k, (s) => drawBoss(e.r, s, e.boss!.def.color, e.boss!.def.accent, flash));
      return left ? this.mirrored(k, b) : b;
    }
    const k = `z:${def.id}:${e.r}:${flash ? 1 : 0}`;
    const b = this.sprite(k, (s) => drawZombie(e.r, s, def.color, def.accent, flash, def.id));
    return left ? this.mirrored(k, b) : b;
  }

  /** world -> css px */
  sx(x: number): number {
    return (x - this.camX) * this.zoom + this.cssW / 2;
  }
  sy(y: number): number {
    return (y - this.camY) * this.zoom + this.cssH / 2;
  }

  render(s: GameSession, alpha: number, realDt: number): void {
    const w = s.world;
    const ctx = this.ctx;
    this.time += realDt;
    this.drawCalls = 0;
    const p = w.player;
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    this.camX = lerp(p.px, p.x);
    this.camY = lerp(p.py, p.y);
    let shakeX = 0;
    let shakeY = 0;
    if (this.fx.shake > 0) {
      shakeX = (Math.random() - 0.5) * this.fx.shake;
      shakeY = (Math.random() - 0.5) * this.fx.shake;
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, shakeX * this.dpr, shakeY * this.dpr);
    const z = this.zoom;
    const halfW = this.cssW / 2 / z + 80;
    const halfH = this.cssH / 2 / z + 80;
    const visible = (x: number, y: number, r: number) =>
      Math.abs(x - this.camX) < halfW + r && Math.abs(y - this.camY) < halfH + r;

    this.drawGround(w, halfW, halfH);

    // floor hazards (lingering zones) under everything
    for (const h of w.hazards.items) {
      if (!h.active || h.line || h.delay > 0) continue;
      if (h.kind !== 'toxic' && h.kind !== 'ice' && h.kind !== 'fire') continue;
      if (!visible(h.x, h.y, h.r)) continue;
      ctx.fillStyle =
        h.kind === 'toxic'
          ? 'rgba(128,185,24,0.38)'
          : h.kind === 'ice'
            ? 'rgba(162,210,255,0.42)'
            : 'rgba(255,107,53,0.38)';
      ctx.beginPath();
      ctx.arc(this.sx(h.x), this.sy(h.y), h.r * z, 0, TAU);
      ctx.fill();
    }

    // pickups
    for (const it of w.pickups.items) {
      if (!it.active || !visible(it.x, it.y, 20)) continue;
      const x = this.sx(it.x);
      const y = this.sy(it.y) + Math.sin(this.time * 5 + it.poolIndex) * 2;
      if (it.kind === 'gem') {
        const col = it.value >= 20 ? '#ff4d6d' : it.value >= 5 ? '#4cc9f0' : '#80ed99';
        const r = it.value >= 20 ? 9 : it.value >= 5 ? 7 : 5;
        const sp = this.sprite(`gem:${col}:${r}`, (sc) => drawGem(r, sc, col));
        this.blit(sp, x, y);
      } else {
        const icon =
          it.kind === 'gold'
            ? '🪙'
            : it.kind === 'heal'
              ? '🍗'
              : it.kind === 'magnet'
                ? '🧲'
                : it.kind === 'chest'
                  ? '🎁'
                  : '📦';
        const size = it.kind === 'chest' || it.kind === 'supply' ? 30 : 18;
        if (it.kind === 'chest' || it.kind === 'supply') {
          const glow = this.sprite('glow:chest', (sc) => drawGlowDot(14, sc, '#ffd60a'));
          this.blit(glow, x, y);
        }
        ctx.font = `${Math.round(size * z)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(icon, x, y);
      }
    }

    this.drawObstacles(w, visible);

    // enemies
    for (const e of w.enemies.items) {
      if (!e.active || !visible(e.x, e.y, e.r)) continue;
      const x = this.sx(lerp(e.px, e.x));
      const y = this.sy(lerp(e.py, e.y));
      if (e.elite) {
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, (e.r + 5 + Math.sin(this.time * 8) * 2) * z, 0, TAU);
        ctx.stroke();
      }
      const sp = this.enemySprite(e, e.flash > 0 && (e.state !== 1 || Math.floor(this.time * 12) % 2 === 0));
      this.blit(sp, x, y);
      if (e.frozenT > 0 || e.slowF < 0.7) {
        ctx.fillStyle = e.frozenT > 0 ? 'rgba(202,240,248,0.6)' : 'rgba(162,210,255,0.3)';
        ctx.beginPath();
        ctx.arc(x, y, e.r * z, 0, TAU);
        ctx.fill();
      }
      if (e.burnT > 0 && this.quality !== 'low') {
        ctx.fillStyle = 'rgba(255,107,53,0.35)';
        ctx.beginPath();
        ctx.arc(x, y - e.r * 0.5 * z, e.r * 0.5 * z, 0, TAU);
        ctx.fill();
      }
      if (e.elite || (e.hp < e.maxHp && e.maxHp > 60 && !e.boss)) {
        const bw = e.r * 2 * z;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - bw / 2, y - (e.r + 9) * z, bw, 4);
        ctx.fillStyle = e.elite ? '#ffd60a' : '#ef476f';
        ctx.fillRect(x - bw / 2, y - (e.r + 9) * z, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }

    this.drawWeapons(w, lerp);

    // player projectiles
    for (const pr of w.projectiles.items) {
      if (!pr.active || !visible(pr.x, pr.y, 20)) continue;
      const x = this.sx(lerp(pr.px, pr.x));
      const y = this.sy(lerp(pr.py, pr.y));
      if (pr.mode !== 0) {
        // spinning boomerang
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(this.time * 18);
        ctx.fillStyle = pr.color;
        ctx.strokeStyle = '#1b1b1e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-pr.r * z, 0);
        ctx.quadraticCurveTo(0, -pr.r * z * 1.4, pr.r * z, 0);
        ctx.quadraticCurveTo(0, -pr.r * z * 0.4, -pr.r * z, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (this.quality !== 'low') {
        ctx.strokeStyle = pr.color;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = Math.max(2, pr.r * z);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - pr.vx * 0.035 * z, y - pr.vy * 0.035 * z);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const sp = this.sprite(`dot:${pr.color}:${Math.round(pr.r)}`, (sc) => drawGlowDot(pr.r, sc, pr.color));
      this.blit(sp, x, y);
    }

    this.drawPlayer(w, lerp);

    // enemy bullets: high-contrast, always on top of friendly effects
    for (const b of w.enemyProjectiles.items) {
      if (!b.active || !visible(b.x, b.y, 10)) continue;
      const x = this.sx(lerp(b.px, b.x));
      const y = this.sy(lerp(b.py, b.y));
      ctx.fillStyle = b.reflected ? '#64dfdf' : '#ff006e';
      ctx.beginPath();
      ctx.arc(x, y, (b.r + 2) * z, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, b.r * 0.5 * z, 0, TAU);
      ctx.fill();
    }

    this.drawEffects();
    this.drawTelegraphs(w, lerp);
    this.drawOffscreenBossArrow(w);

    // full-screen flash & low-hp vignette
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.fx.flash > 0) {
      ctx.globalAlpha = this.fx.flash * 0.5;
      ctx.fillStyle = this.fx.flashColor;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
      ctx.globalAlpha = 1;
    }
    if (w.mods.playerSpeed < 1) {
      ctx.fillStyle = 'rgba(214,170,100,0.22)';
      ctx.fillRect(0, 0, this.cssW, this.cssH);
    }
    if (w.activeEvents.some((e) => e.id === 'bloodMoon')) {
      ctx.fillStyle = 'rgba(180,0,40,0.12)';
      ctx.fillRect(0, 0, this.cssW, this.cssH);
    }
    const hpf = p.hp / p.maxHp;
    if (hpf < 0.3 && !p.dead) {
      const g = ctx.createRadialGradient(
        this.cssW / 2,
        this.cssH / 2,
        Math.min(this.cssW, this.cssH) * 0.3,
        this.cssW / 2,
        this.cssH / 2,
        Math.max(this.cssW, this.cssH) * 0.7,
      );
      g.addColorStop(0, 'rgba(255,0,60,0)');
      g.addColorStop(1, `rgba(255,0,60,${0.35 * (1 - hpf / 0.3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
    }
  }

  private blit(sp: Sprite, x: number, y: number): void {
    const w = sp.w / this.dpr;
    const h = sp.h / this.dpr;
    this.ctx.drawImage(sp.canvas as CanvasImageSource, x - w / 2, y - h / 2, w, h);
    this.drawCalls++;
  }

  private drawGround(w: World, halfW: number, halfH: number): void {
    const ctx = this.ctx;
    const m = w.map;
    ctx.fillStyle = '#111';
    ctx.fillRect(-50, -50, this.cssW + 100, this.cssH + 100);
    const s = m.size;
    const x0 = this.sx(-s);
    const y0 = this.sy(-s);
    ctx.fillStyle = m.ground;
    ctx.fillRect(x0, y0, s * 2 * this.zoom, s * 2 * this.zoom);
    // checker tiles + deterministic decor (no stored objects: memory stays flat)
    const T = 128;
    const minX = Math.floor((this.camX - halfW) / T);
    const maxX = Math.floor((this.camX + halfW) / T);
    const minY = Math.floor((this.camY - halfH) / T);
    const maxY = Math.floor((this.camY + halfH) / T);
    const z = this.zoom;
    for (let tx = minX; tx <= maxX; tx++) {
      for (let ty = minY; ty <= maxY; ty++) {
        if (tx * T < -s || ty * T < -s || tx * T >= s || ty * T >= s) continue;
        const sx = this.sx(tx * T);
        const sy = this.sy(ty * T);
        if (((tx + ty) & 1) === 0) {
          ctx.fillStyle = m.ground2;
          ctx.fillRect(sx, sy, T * z + 0.5, T * z + 0.5);
        }
        const h = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
        if (h % 5 === 0) {
          ctx.fillStyle = m.decor;
          const dx = (h % 97) / 97;
          const dy = ((h >> 8) % 89) / 89;
          const r = 3 + (h % 7);
          ctx.beginPath();
          if (m.id === 'space') ctx.arc(sx + dx * T * z, sy + dy * T * z, 1.5, 0, TAU);
          else ctx.ellipse(sx + dx * T * z, sy + dy * T * z, r * z * 1.6, r * z, 0, 0, TAU);
          ctx.fill();
        }
      }
    }
    // arena border
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(x0, y0, s * 2 * this.zoom, s * 2 * this.zoom);
  }

  private drawObstacles(w: World, visible: (x: number, y: number, r: number) => boolean): void {
    const ctx = this.ctx;
    const m = w.map;
    const rect = RECT_MAPS.has(m.id);
    const z = this.zoom;
    for (const o of w.obstacles) {
      if (!visible(o.x, o.y, o.r)) continue;
      const x = this.sx(o.x);
      const y = this.sy(o.y);
      const r = o.r * z;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.15, y + r * 0.25, r, r * 0.8, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = m.obstacleColor;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (rect) ctx.roundRect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7, r * 0.25);
      else ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = m.obstacleTop;
      ctx.beginPath();
      if (rect) ctx.roundRect(x - r * 0.6, y - r * 0.7, r * 1.2, r * 0.7, r * 0.15);
      else ctx.arc(x - r * 0.2, y - r * 0.25, r * 0.55, 0, TAU);
      ctx.fill();
    }
  }

  private drawWeapons(w: World, lerp: (a: number, b: number) => number): void {
    const ctx = this.ctx;
    const p = w.player;
    const px = this.sx(lerp(p.px, p.x));
    const py = this.sy(lerp(p.py, p.y));
    const z = this.zoom;
    for (const wi of p.weapons) {
      const s = wi.stats;
      switch (wi.def.kind) {
        case 'aura': {
          ctx.fillStyle = wi.def.color;
          ctx.globalAlpha = 0.16 + Math.sin(this.time * 4) * 0.04;
          ctx.beginPath();
          ctx.arc(px, py, s.area * z, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = wi.def.color;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case 'shield': {
          ctx.strokeStyle = wi.def.color;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 3;
          ctx.setLineDash([10, 6]);
          ctx.lineDashOffset = -this.time * 30;
          ctx.beginPath();
          ctx.arc(px, py, s.area * 0.85 * z, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
          break;
        }
        case 'orbit': {
          const bladeR = 14 * Math.sqrt(p.stats.area) * z;
          for (let i = 0; i < s.count; i++) {
            const a = wi.angle + (i / s.count) * TAU;
            const ring = wi.def.evolved && i % 2 === 1 ? s.area * 0.6 : s.area;
            const bx = px + Math.cos(a) * ring * z;
            const by = py + Math.sin(a) * ring * z;
            ctx.save();
            ctx.translate(bx, by);
            ctx.rotate(this.time * 14);
            ctx.fillStyle = wi.def.color;
            ctx.strokeStyle = '#1b1b1e';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let k = 0; k < 4; k++) {
              const aa = (k / 4) * TAU;
              ctx.lineTo(Math.cos(aa) * bladeR, Math.sin(aa) * bladeR);
              ctx.lineTo(Math.cos(aa + 0.4) * bladeR * 0.35, Math.sin(aa + 0.4) * bladeR * 0.35);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          break;
        }
        case 'drone': {
          for (const d of wi.drones) {
            const x = this.sx(d.x);
            const y = this.sy(d.y);
            ctx.fillStyle = wi.def.color;
            ctx.strokeStyle = '#1b1b1e';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(x, y, 11 * z, 7 * z, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ff006e';
            ctx.beginPath();
            ctx.arc(x, y, 2.5 * z, 0, TAU);
            ctx.fill();
          }
          break;
        }
        default:
          break;
      }
    }
    for (const t of w.turrets) {
      const x = this.sx(t.x);
      const y = this.sy(t.y);
      ctx.fillStyle = '#6c757d';
      ctx.strokeStyle = '#1b1b1e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 12 * z, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#adb5bd';
      ctx.lineWidth = 5 * z;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(t.angle) * 18 * z, y + Math.sin(t.angle) * 18 * z);
      ctx.stroke();
    }
    for (const t of w.tornadoes) {
      const x = this.sx(t.x);
      const y = this.sy(t.y);
      const r = t.weapon.stats.area * z;
      ctx.strokeStyle = t.weapon.def.color;
      ctx.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = 0.65 - k * 0.15;
        ctx.beginPath();
        ctx.ellipse(
          x,
          y - k * r * 0.25,
          r * (1 - k * 0.25),
          r * 0.35 * (1 - k * 0.2),
          0,
          this.time * 10 + k,
          this.time * 10 + k + Math.PI * 1.6,
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawPlayer(w: World, lerp: (a: number, b: number) => number): void {
    const ctx = this.ctx;
    const p = w.player;
    const x = this.sx(lerp(p.px, p.x));
    const y = this.sy(lerp(p.py, p.y));
    const z = this.zoom;
    if (p.dead) return;
    const blink = (p.invulnT > 0 && p.invulnT < 50) || p.hurtFlash > 0;
    if (blink && Math.floor(this.time * 16) % 2 === 0) ctx.globalAlpha = 0.5;
    const key = `hero:${p.char.id}`;
    const base = this.sprite(key, (s) => drawHero(p.r, s, p.char.color, p.char.accent));
    const sp = p.facingX < 0 ? this.mirrored(key, base) : base;
    const bob = p.moving ? Math.sin(this.time * 14) * 2 : 0;
    this.blit(sp, x, y + bob);
    ctx.globalAlpha = 1;
    if (p.invulnT > 0 && p.invulnT < 50 && p.char.skill.kind === 'invulnerable') {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, (p.r + 10) * z, 0, TAU);
      ctx.stroke();
    }
    // facing indicator
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    const fx = x + p.facingX * (p.r + 12) * z;
    const fy = y + p.facingY * (p.r + 12) * z;
    ctx.arc(fx, fy, 3 * z, 0, TAU);
    ctx.fill();
  }

  private drawEffects(): void {
    const ctx = this.ctx;
    const z = this.zoom;
    for (const s of this.fx.shapes) {
      const t = s.life / s.max;
      ctx.globalAlpha = Math.max(0, t);
      ctx.strokeStyle = s.color;
      switch (s.kind) {
        case 'ring':
        case 'nova': {
          ctx.lineWidth = s.kind === 'nova' ? 8 * t + 2 : 4 * t + 1;
          ctx.beginPath();
          ctx.arc(this.sx(s.x), this.sy(s.y), s.r * z * (1.15 - t * 0.35), 0, TAU);
          ctx.stroke();
          if (s.kind === 'nova') {
            ctx.globalAlpha = t * 0.25;
            ctx.fillStyle = s.color;
            ctx.fill();
          }
          break;
        }
        case 'bolt': {
          const x = this.sx(s.x);
          const y = this.sy(s.y);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x + 10, y - 260 * z);
          for (let i = 1; i <= 6; i++)
            ctx.lineTo(x + Math.sin(s.seed + i * 3) * 14 * z, y - 260 * z + (260 * z * i) / 6);
          ctx.stroke();
          ctx.fillStyle = s.color;
          ctx.globalAlpha = t * 0.4;
          ctx.beginPath();
          ctx.arc(x, y, s.r * z, 0, TAU);
          ctx.fill();
          break;
        }
        case 'chain': {
          ctx.lineWidth = 3;
          ctx.beginPath();
          const x1 = this.sx(s.x);
          const y1 = this.sy(s.y);
          const x2 = this.sx(s.x2);
          const y2 = this.sy(s.y2);
          ctx.moveTo(x1, y1);
          for (let i = 1; i < 4; i++) {
            ctx.lineTo(
              x1 + ((x2 - x1) * i) / 4 + Math.sin(s.seed + i) * 8,
              y1 + ((y2 - y1) * i) / 4 + Math.cos(s.seed + i) * 8,
            );
          }
          ctx.lineTo(x2, y2);
          ctx.stroke();
          break;
        }
        case 'beam': {
          ctx.lineCap = 'round';
          ctx.lineWidth = s.r * 2 * z * t;
          ctx.beginPath();
          ctx.moveTo(this.sx(s.x), this.sy(s.y));
          ctx.lineTo(this.sx(s.x2), this.sy(s.y2));
          ctx.stroke();
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = s.r * 0.7 * z * t;
          ctx.stroke();
          ctx.lineCap = 'butt';
          break;
        }
        case 'blink': {
          ctx.lineWidth = 6 * t;
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = '#adb5bd';
          ctx.beginPath();
          ctx.moveTo(this.sx(s.x), this.sy(s.y));
          ctx.lineTo(this.sx(s.x2), this.sy(s.y2));
          ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'levelup': {
          ctx.strokeStyle = '#ffd60a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(this.sx(this.camX), this.sy(this.camY), (1 - t) * s.r * 2 * z, 0, TAU);
          ctx.stroke();
          break;
        }
        case 'evolve': {
          ctx.lineWidth = 6;
          for (let k = 0; k < 3; k++) {
            ctx.beginPath();
            ctx.arc(this.sx(this.camX), this.sy(this.camY), ((1 - t) * s.r + k * 25) * z, 0, TAU);
            ctx.stroke();
          }
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
    for (const p of this.fx.particles) {
      const a = p.life / p.max;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size * z * (0.5 + a * 0.5);
      ctx.fillRect(this.sx(p.x) - s / 2, this.sy(p.y) - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    if (this.fx.nums.length) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      for (const n of this.fx.nums) {
        ctx.globalAlpha = Math.min(1, n.life * 3);
        ctx.font = n.crit
          ? `900 ${Math.round(18 * Math.sqrt(z))}px system-ui, sans-serif`
          : `700 ${Math.round(13 * Math.sqrt(z))}px system-ui, sans-serif`;
        ctx.fillStyle = n.crit ? '#ffd60a' : '#ffffff';
        const txt = String(Math.round(n.value));
        const x = this.sx(n.x);
        const y = this.sy(n.y);
        ctx.strokeText(txt, x, y);
        ctx.fillText(txt, x, y);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Danger telegraphs are drawn last so they are never hidden behind effects. */
  private drawTelegraphs(w: World, lerp: (a: number, b: number) => number): void {
    const ctx = this.ctx;
    const z = this.zoom;
    const pulse = 0.55 + Math.sin(this.time * 14) * 0.25;
    for (const h of w.hazards.items) {
      if (!h.active || h.delay <= 0) continue;
      const prog = 1 - h.delay / h.totalDelay;
      const danger = h.owner !== 'player';
      const col = danger ? '255,0,80' : '255,170,0';
      if (h.line) {
        ctx.strokeStyle = `rgba(${col},${0.35 + prog * 0.4})`;
        ctx.lineWidth = Math.max(2, h.r * 2 * z * (0.3 + prog * 0.7));
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(this.sx(h.x), this.sy(h.y));
        ctx.lineTo(this.sx(h.x2), this.sy(h.y2));
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      const x = this.sx(h.x);
      const y = this.sy(h.y);
      ctx.fillStyle = `rgba(${col},${danger ? 0.18 : 0.1})`;
      ctx.beginPath();
      ctx.arc(x, y, h.r * z, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(${col},${danger ? 0.3 : 0.18})`;
      ctx.beginPath();
      ctx.arc(x, y, h.r * z * prog, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(${col},${danger ? pulse : 0.5})`;
      ctx.lineWidth = danger ? 3 : 2;
      ctx.beginPath();
      ctx.arc(x, y, h.r * z, 0, TAU);
      ctx.stroke();
    }
    // exploder fuse rings and charger aim lines
    for (const e of w.enemies.items) {
      if (!e.active || e.state !== 1) continue;
      const x = this.sx(lerp(e.px, e.x));
      const y = this.sy(lerp(e.py, e.y));
      if (e.def.behavior === 'exploder') {
        ctx.strokeStyle = `rgba(255,123,0,${pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 72 * z, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,123,0,0.15)';
        ctx.fill();
      } else if (e.def.behavior === 'charger') {
        ctx.strokeStyle = `rgba(255,0,80,${pulse})`;
        ctx.lineWidth = e.r * 1.6 * z;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + e.dirX * 240 * z, y + e.dirY * 240 * z);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    for (const b of w.bosses) {
      const st = b.boss;
      if (!st || !b.active) continue;
      const x = this.sx(lerp(b.px, b.x));
      const y = this.sy(lerp(b.py, b.y));
      if (st.mode === 'telegraph' && st.pattern) {
        const pat = st.pattern;
        ctx.globalAlpha = 0.25 + pulse * 0.3;
        ctx.fillStyle = '#ff0050';
        ctx.strokeStyle = '#ff0050';
        if (pat.kind === 'fan') {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.arc(x, y, 420 * z, st.aimAngle - pat.arc / 2, st.aimAngle + pat.arc / 2);
          ctx.closePath();
          ctx.fill();
        } else if (pat.kind === 'charge') {
          ctx.lineWidth = b.r * 2 * z;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(
            x + Math.cos(st.aimAngle) * pat.distance * z,
            y + Math.sin(st.aimAngle) * pat.distance * z,
          );
          ctx.stroke();
        } else if (pat.kind === 'ring') {
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(x, y, (b.r + 30) * z, 0, TAU);
          ctx.stroke();
        } else if (pat.kind === 'summon') {
          ctx.lineWidth = 4;
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.arc(x, y, (b.r + 40) * z, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
      }
      if (st.mode === 'intro' || st.mode === 'transition') {
        ctx.strokeStyle = st.def.accent;
        ctx.lineWidth = 5;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.arc(x, y, (b.r + 14 + Math.sin(this.time * 10) * 6) * z, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawOffscreenBossArrow(w: World): void {
    const ctx = this.ctx;
    for (const b of w.bosses) {
      const x = this.sx(b.x);
      const y = this.sy(b.y);
      if (x > 0 && x < this.cssW && y > 0 && y < this.cssH) continue;
      const cx = this.cssW / 2;
      const cy = this.cssH / 2;
      const a = Math.atan2(y - cy, x - cx);
      const m = 34;
      const ex = Math.max(m, Math.min(this.cssW - m, cx + Math.cos(a) * this.cssW));
      const ey = Math.max(m, Math.min(this.cssH - m, cy + Math.sin(a) * this.cssH));
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.fillStyle = '#ff0050';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -11);
      ctx.lineTo(-10, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}
