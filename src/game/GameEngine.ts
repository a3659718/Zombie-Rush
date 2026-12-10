import { GAME } from '../config/game.config';
import { DEFAULT_BALANCE, type Balance } from '../config/balance.config';
import type { MatchConfig, MatchResult } from '../types/game';
import { GameSession, type SessionPhase } from './session/GameSession';
import { Renderer, type QualityLevel } from './rendering/Renderer';
import type { FxSettings } from './rendering/EffectManager';
import { InputManager, type JoystickMode } from './input/InputManager';
import type { PlayerInput } from './input/PlayerInput';
import { audio } from './audio/AudioManager';
import { PerformanceMonitor, memoryMB } from './core/PerformanceMonitor';
import type { UpgradeOption } from './systems/upgrades';
import { skillCooldown } from './systems/player';
import { stageIndex } from './systems/director';
import { evolutionStatus } from './systems/evolution';
import type { GameEvents } from './core/EventBus';

export interface EngineSettings extends FxSettings {
  quality: 'auto' | QualityLevel;
  joystick: JoystickMode;
  showFps: boolean;
}

export interface HudWeapon {
  id: string;
  icon: string;
  level: number;
  evolved: boolean;
  evoReady: boolean;
  evoPassive?: string;
  evoResult?: string;
  weaponReady?: boolean;
  passiveReady?: boolean;
}

export interface HudSnapshot {
  phase: SessionPhase;
  countdown: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNext: number;
  time: number;
  remaining: number;
  timed: boolean;
  kills: number;
  gold: number;
  weapons: HudWeapon[];
  passives: { id: string; icon: string; level: number }[];
  skillCd: number;
  skillMax: number;
  skillKind: string;
  boss: { id: string; hp: number; maxHp: number; phase: number; mini: boolean } | null;
  bossWarning: { id: string; mini: boolean } | null;
  events: { id: string; remaining: number; duration: number }[];
  rerolls: number;
  skips: number;
  banishes: number;
  invulnerable: boolean;
}

export interface DebugStats {
  fps: number;
  frameMs: number;
  simMs: number;
  renderMs: number;
  tick: number;
  enemies: number;
  projectiles: number;
  enemyProjectiles: number;
  particles: number;
  gems: number;
  hazards: number;
  collisionQps: number;
  gridQueriesPerSec: number;
  gridBuckets: string;
  pools: string;
  spawnBudget: number;
  stage: number;
  dps: number;
  state: string;
  quality: string;
  dpr: number;
  memory: string;
  drawCalls: number;
}

export type ToastKind = 'event' | 'boss' | 'evolve' | 'info' | 'hazard' | 'achievement';
export interface Toast {
  kind: ToastKind;
  id: string;
  extra?: string;
}

export interface EngineCallbacks {
  onHud?: (h: HudSnapshot) => void;
  onLevelUp?: (opts: UpgradeOption[]) => void;
  onEnd?: (r: MatchResult) => void;
  onToast?: (t: Toast) => void;
  onDebug?: (d: DebugStats) => void;
  onPhase?: (p: SessionPhase) => void;
}

/**
 * GameEngine: binds a GameSession to the browser (rAF loop with fixed-step accumulator,
 * renderer, input, audio, visibility handling). React talks to it only through this API
 * and receives throttled snapshots via callbacks.
 */
export class GameEngine {
  session: GameSession;
  readonly renderer: Renderer;
  readonly input: InputManager;
  readonly perf = new PerformanceMonitor();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private hudT = 0;
  private dbgT = 0;
  private running = false;
  private inputBuf: PlayerInput = { moveX: 0, moveY: 0, skill: false };
  private lastPhase: SessionPhase | null = null;
  private disposers: (() => void)[] = [];
  private bossWarning: { id: string; mini: boolean } | null = null;
  private lastDamage = 0;
  private dpsWindow: number[] = [];
  private qualityTimer = 0;
  private lastCollisions = 0;
  private lastQueries = 0;
  timeScale = 1;
  debug = false;
  settings: EngineSettings;
  cfg: MatchConfig;

  constructor(
    private readonly container: HTMLElement,
    canvas: HTMLCanvasElement,
    cfg: MatchConfig,
    settings: EngineSettings,
    private readonly cb: EngineCallbacks,
    private readonly balance: Balance = DEFAULT_BALANCE,
  ) {
    this.settings = settings;
    this.cfg = cfg;
    this.renderer = new Renderer(canvas, settings);
    this.renderer.setQuality(settings.quality === 'auto' ? 'high' : settings.quality);
    this.input = new InputManager(container, settings.joystick);
    this.session = this.createSession(cfg);
    const onVis = () => {
      if (document.hidden) {
        this.pause('hidden');
        audio.suspend();
      } else audio.resume();
    };
    document.addEventListener('visibilitychange', onVis);
    this.disposers.push(() => document.removeEventListener('visibilitychange', onVis));
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.disposers.push(() => ro.disconnect());
    this.resize();
  }

  private createSession(cfg: MatchConfig): GameSession {
    const s = new GameSession(cfg, this.balance, { countdown: cfg.benchmark ? 0 : GAME.countdown });
    this.bindSession(s);
    this.renderer.fx.reset();
    this.bossWarning = null;
    this.lastDamage = 0;
    this.dpsWindow = [];
    return s;
  }

  private bindSession(s: GameSession): void {
    const bus = s.bus;
    const toast = (t: Toast) => this.cb.onToast?.(t);
    bus.on('WEAPON_FIRED', () => audio.play('shoot', 0.9 + Math.random() * 0.2));
    bus.on('PLAYER_LEVEL_UP', () => audio.play('levelup'));
    bus.on('BOSS_WARNING', (e) => {
      this.bossWarning = e;
      audio.play('bossWarning');
      toast({ kind: 'boss', id: e.id, extra: e.mini ? 'mini' : 'final' });
    });
    bus.on('BOSS_SPAWNED', () => {
      this.bossWarning = null;
    });
    bus.on('BOSS_TELEGRAPH', () => audio.play('telegraph'));
    bus.on('BOSS_PHASE_CHANGED', (e) => toast({ kind: 'boss', id: e.id, extra: `phase${e.phase}` }));
    bus.on('BOSS_DEFEATED', (e) => toast({ kind: 'boss', id: e.id, extra: 'defeated' }));
    bus.on('WEAPON_EVOLVED', (e: GameEvents['WEAPON_EVOLVED']) =>
      toast({ kind: 'evolve', id: e.to, extra: e.from }),
    );
    bus.on('RANDOM_EVENT_STARTED', (e) => toast({ kind: 'event', id: e.id }));
    bus.on('HAZARD_WARNING', (e) => toast({ kind: 'hazard', id: e.kind }));
    bus.on('SKILL_USED', () => audio.play('skill'));
    bus.on('LOOT_COLLECTED', (e) => {
      if (e.kind !== 'gem') audio.play('pickup');
    });
    bus.on('GAME_ENDED', (e) => {
      audio.play(e.result.outcome === 'defeat' ? 'defeat' : 'victory');
      audio.intensity = 0;
      this.emitHud();
      this.cb.onEnd?.(e.result);
    });
  }

  resize(): void {
    const r = this.container.getBoundingClientRect();
    this.renderer.resize(r.width, r.height);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.input.onPauseKey = () => (this.session.phase === 'paused' ? this.resume() : this.pause('user'));
    this.input.onNumberKey = (n) => this.chooseUpgrade(n - 1);
    this.last = performance.now();
    audio.startMusic(this.session.world.map.musicRoot);
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private frame(now: number): void {
    const t0 = performance.now();
    const realDt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    const s = this.session;
    const fixed = s.world.fixedDt;
    const live = s.phase === 'playing' || s.phase === 'countdown';
    if (live) this.acc += realDt * this.timeScale;
    else this.acc = 0;
    let steps = 0;
    const maxSteps =
      this.timeScale > 1 ? Math.ceil(GAME.maxCatchUpSteps * this.timeScale) : GAME.maxCatchUpSteps;
    while (this.acc >= fixed && steps < maxSteps) {
      s.step(this.input.poll(this.inputBuf));
      this.acc -= fixed;
      steps++;
      if (s.phase !== 'playing' && s.phase !== 'countdown') {
        this.acc = 0;
        break;
      }
    }
    if (steps >= maxSteps) this.acc = 0; // drop time instead of spiralling
    const t1 = performance.now();
    this.renderer.fx.drain(s.world, (f) => this.fxSound(f.type, f.color));
    if (live || s.phase === 'ended') this.renderer.fx.update(realDt);
    this.renderer.render(s, live ? this.acc / fixed : 1, realDt);
    const t2 = performance.now();
    this.perf.push(realDt * 1000, t1 - t0, t2 - t1);

    if (s.phase !== this.lastPhase) {
      const prev = this.lastPhase;
      this.lastPhase = s.phase;
      this.cb.onPhase?.(s.phase);
      if (s.phase === 'levelup' && s.levelUpOptions) this.cb.onLevelUp?.(s.levelUpOptions);
      if (prev === 'levelup' && s.phase !== 'levelup') this.input.reset();
    }
    this.hudT -= realDt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.emitHud();
      audio.intensity = Math.min(1, s.world.enemies.active / 200 + (s.world.bosses.length ? 0.5 : 0));
    }
    this.adaptQuality(realDt);
    if (this.debug || this.settings.showFps) {
      this.dbgT -= realDt;
      if (this.dbgT <= 0) {
        this.dbgT = 0.5;
        this.cb.onDebug?.(this.debugStats());
      }
    }
  }

  private fxSound(type: string, color: string): void {
    switch (type) {
      case 'death':
        audio.play('kill', 0.8 + Math.random() * 0.4);
        break;
      case 'explosion':
        audio.play('explosion');
        break;
      case 'bolt':
      case 'chain':
        audio.play('zap');
        break;
      case 'playerHit':
        audio.play('hurt');
        break;
      case 'pickup':
        if (color === 'gem') audio.play('xp', 0.9 + Math.random() * 0.3);
        break;
      case 'evolve':
        audio.play('evolve');
        break;
      case 'bossDeath':
        audio.play('bossDefeat');
        break;
      case 'hit':
        audio.play('hit');
        break;
    }
  }

  /** Lowers visual quality under sustained load. Never touches simulation rules. */
  private adaptQuality(dt: number): void {
    if (this.settings.quality !== 'auto') return;
    this.qualityTimer += dt;
    if (this.qualityTimer < 2) return;
    this.qualityTimer = 0;
    const q = this.renderer.quality;
    const next = nextQuality(
      q,
      this.perf.avgSim + this.perf.avgRender,
      this.perf.avgFrame,
      this.perf.totalFrames,
    );
    if (next !== q) this.renderer.setQuality(next);
  }

  hud(): HudSnapshot {
    const s = this.session;
    const w = s.world;
    const p = w.player;
    const boss = w.bosses.find((b) => b.active && b.boss) ?? null;
    return {
      phase: s.phase,
      countdown: s.countdown,
      hp: p.hp,
      maxHp: p.maxHp,
      level: p.level,
      xp: p.xp,
      xpNext: p.xpNext,
      time: w.time,
      remaining: s.remaining,
      timed: s.timed,
      kills: w.stats.kills,
      gold: Math.floor(w.stats.gold),
      weapons: p.weapons.map((wi) => {
        const st = evolutionStatus(p, wi);
        return {
          id: wi.def.id,
          icon: wi.def.icon,
          level: wi.level,
          evolved: !!wi.def.evolved,
          evoReady: !!st && st.weaponReady && st.passiveReady,
          evoPassive: st?.recipe.passive,
          evoResult: st?.recipe.result,
          weaponReady: st?.weaponReady,
          passiveReady: st?.passiveReady,
        };
      }),
      passives: p.passives.map((x) => ({ id: x.def.id, icon: x.def.icon, level: x.level })),
      skillCd: Math.max(0, p.skillCd),
      skillMax: skillCooldown(w),
      skillKind: p.char.skill.kind,
      boss: boss?.boss
        ? {
            id: boss.boss.def.id,
            hp: boss.hp,
            maxHp: boss.maxHp,
            phase: boss.boss.phase + 1,
            mini: boss.boss.mini,
          }
        : null,
      bossWarning: w.pendingBoss ? this.bossWarning : null,
      events: w.activeEvents.map((e) => ({ id: e.id, remaining: e.remaining, duration: e.duration })),
      rerolls: s.rerolls,
      skips: s.skips,
      banishes: s.banishes,
      invulnerable: p.invulnT > 0,
    };
  }

  private emitHud(): void {
    this.cb.onHud?.(this.hud());
  }

  debugStats(): DebugStats {
    const w = this.session.world;
    const dmg = w.stats.damageDealt;
    this.dpsWindow.push(dmg - this.lastDamage);
    this.lastDamage = dmg;
    if (this.dpsWindow.length > 6) this.dpsWindow.shift();
    const dps = this.dpsWindow.reduce((a, b) => a + b, 0) / (this.dpsWindow.length * 0.5);
    const coll = w.stats.collisionChecks - this.lastCollisions;
    this.lastCollisions = w.stats.collisionChecks;
    const q = w.grid.queries - this.lastQueries;
    this.lastQueries = w.grid.queries;
    const mem = memoryMB();
    return {
      fps: Math.round(this.perf.fps),
      frameMs: round2(this.perf.avgFrame),
      simMs: round2(this.perf.avgSim),
      renderMs: round2(this.perf.avgRender),
      tick: w.tick,
      enemies: w.enemies.active,
      projectiles: w.projectiles.active,
      enemyProjectiles: w.enemyProjectiles.active,
      particles: this.renderer.fx.particles.length,
      gems: w.pickups.items.reduce((n, p) => n + (p.active && p.kind === 'gem' ? 1 : 0), 0),
      hazards: w.hazards.active,
      collisionQps: Math.round(coll * 2),
      gridQueriesPerSec: Math.round(q * 2),
      gridBuckets: `${w.grid.usedBuckets()}/${w.grid.buckets}`,
      pools: `E ${w.enemies.active}/${w.enemies.capacity} P ${w.projectiles.active}/${w.projectiles.capacity} G ${w.pickups.active}/${w.pickups.capacity} H ${w.hazards.active}/${w.hazards.capacity}`,
      spawnBudget: round2(w.budget),
      stage: stageIndex(w) + 1,
      dps: Math.round(dps),
      state: this.session.phase,
      quality: this.renderer.quality,
      dpr: this.renderer.dpr,
      memory: mem === null ? 'unavailable' : `${mem} MB`,
      drawCalls: this.renderer.drawCalls,
    };
  }

  pause(reason = 'user'): void {
    if (this.session.phase === 'ended') return;
    this.session.pause(reason);
    this.input.reset();
    this.emitHud();
  }

  resume(): void {
    // called from a tap / key press: the one moment iOS lets us restart an interrupted AudioContext
    audio.unlock();
    this.input.reset();
    this.session.resume();
    this.last = performance.now();
    this.emitHud();
  }

  chooseUpgrade(i: number): boolean {
    const ok = this.session.chooseUpgrade(i);
    if (ok) this.afterUpgrade();
    return ok;
  }
  reroll(): boolean {
    const ok = this.session.reroll();
    if (ok && this.session.levelUpOptions) this.cb.onLevelUp?.(this.session.levelUpOptions);
    this.emitHud();
    return ok;
  }
  skip(): boolean {
    const ok = this.session.skip();
    if (ok) this.afterUpgrade();
    return ok;
  }
  banish(i: number): boolean {
    const ok = this.session.banish(i);
    if (ok && this.session.levelUpOptions) this.cb.onLevelUp?.(this.session.levelUpOptions);
    this.emitHud();
    return ok;
  }
  private afterUpgrade(): void {
    // a queued level-up opens the next selection immediately
    if (this.session.phase === 'levelup' && this.session.levelUpOptions)
      this.cb.onLevelUp?.(this.session.levelUpOptions);
    this.emitHud();
  }

  activateSkill(): void {
    this.input.triggerSkill();
  }

  quit(): void {
    this.session.quit();
  }

  /** Starts a fresh match with the same (or new) config, releasing everything from the last one. */
  restart(cfg: MatchConfig = this.cfg): void {
    this.session.dispose();
    this.cfg = cfg;
    this.session = this.createSession(cfg);
    this.lastPhase = null;
    this.acc = 0;
    this.input.reset();
    audio.startMusic(this.session.world.map.musicRoot);
  }

  applySettings(s: EngineSettings): void {
    this.settings = s;
    this.renderer.fx.settings = s;
    if (s.quality !== 'auto') this.renderer.setQuality(s.quality);
    this.input.setMode(s.joystick);
  }

  dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.session.dispose();
    this.input.dispose();
    audio.stopMusic();
    for (const d of this.disposers) d();
    this.disposers = [];
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Adaptive quality step (pure, unit-tested). Decides on the work actually done per frame
 * (sim + render ms), not on the frame interval alone: devices capped at 30 fps (iOS Low Power
 * Mode, battery savers) have ~33 ms intervals with an idle CPU and must not be pushed to blurry
 * low quality. Below 25 fps (interval > 40 ms) quality drops regardless of the cause.
 */
export function nextQuality(
  q: QualityLevel,
  workMs: number,
  intervalMs: number,
  totalFrames: number,
): QualityLevel {
  if ((workMs > 11 || intervalMs > 40) && q !== 'low') return q === 'high' ? 'medium' : 'low';
  if (workMs < 6 && intervalMs < 36 && q !== 'high' && totalFrames > 600)
    return q === 'low' ? 'medium' : 'high';
  return q;
}
