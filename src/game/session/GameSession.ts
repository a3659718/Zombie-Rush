import { CHARACTER_BY_ID } from '../../config/characters.config';
import { MAP_BY_ID } from '../../config/maps.config';
import { cloneBalance, DEFAULT_BALANCE, xpToNext, type Balance } from '../../config/balance.config';
import { GAME } from '../../config/game.config';
import type { MatchConfig, MatchOutcome, MatchResult } from '../../types/game';
import { EventBus } from '../core/EventBus';
import { Rng } from '../core/rng';
import { Pool } from '../pooling/Pool';
import { SpatialHashGrid } from '../spatial/SpatialHashGrid';
import type { PlayerInput } from '../input/PlayerInput';
import {
  createEnemy,
  createEnemyProjectile,
  createHazard,
  createPickup,
  createProjectile,
  FX_CAPACITY,
  type FxRecord,
  type World,
} from './world';
import { computePlayerStats } from '../systems/stats';
import { addWeapon, applyOption, rollOptions, type UpgradeOption } from '../systems/upgrades';
import { generateObstacles } from '../systems/map';
import { updatePlayer } from '../systems/player';
import { updateDirector } from '../systems/director';
import { updateBosses, updateBossQueue } from '../systems/boss';
import { updateEnemies } from '../systems/enemies';
import { updateWeapons } from '../systems/weapons';
import { updateProjectiles } from '../systems/projectiles';
import { updateHazards } from '../systems/hazards';
import { updatePickups } from '../systems/loot';
import { updateEvents } from '../systems/events';

export type SessionPhase = 'countdown' | 'playing' | 'levelup' | 'paused' | 'ended';

export interface SessionOptions {
  countdown?: number;
  capacity?: { enemies?: number; projectiles?: number };
}

/**
 * GameSession owns one match: the World, its fixed-step simulation and the match lifecycle.
 * It is renderer-agnostic and runs headless in tests and balance simulations.
 */
export class GameSession {
  readonly world: World;
  readonly bus = new EventBus();
  phase: SessionPhase;
  countdown: number;
  levelUpOptions: UpgradeOption[] | null = null;
  readonly banished = new Set<string>();
  rerolls: number;
  skips: number;
  banishes: number;
  result: MatchResult | null = null;
  private pausedFrom: SessionPhase = 'playing';
  private started = false;

  constructor(cfg: MatchConfig, balance: Balance = DEFAULT_BALANCE, opts: SessionOptions = {}) {
    const b = cloneBalance(balance);
    const char = CHARACTER_BY_ID[cfg.character] ?? CHARACTER_BY_ID.rookie;
    const map = MAP_BY_ID[cfg.map] ?? MAP_BY_ID.city;
    const master = new Rng(cfg.seed);
    const obs = generateObstacles(map, cfg.seed);
    const stats = computePlayerStats(char, [], cfg.meta);
    const fx: FxRecord[] = [];
    for (let i = 0; i < FX_CAPACITY; i++)
      fx.push({ type: 'dmg', x: 0, y: 0, x2: 0, y2: 0, value: 0, color: '' });
    const enemyCap = opts.capacity?.enemies ?? Math.max(700, (cfg.benchmark?.enemies ?? 0) + 50);
    this.world = {
      cfg,
      balance: b,
      map,
      bus: this.bus,
      time: 0,
      tick: 0,
      rng: master.fork(1),
      spawnRng: master.fork(2),
      upgradeRng: master.fork(3),
      eventRng: master.fork(4),
      player: {
        char,
        x: 0,
        y: 0,
        px: 0,
        py: 0,
        vx: 0,
        vy: 0,
        r: 16,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        facingX: 1,
        facingY: 0,
        iframes: 0,
        invulnT: 0,
        hurtFlash: 0,
        level: 1,
        xp: 0,
        xpNext: xpToNext(b, 1),
        stats,
        weapons: [],
        passives: [],
        skillCd: 3,
        skillActiveT: 0,
        slowT: 0,
        dead: false,
        moving: false,
      },
      enemies: new Pool(enemyCap, createEnemy),
      projectiles: new Pool(
        opts.capacity?.projectiles ?? Math.max(1200, (cfg.benchmark?.projectiles ?? 0) + 400),
        createProjectile,
      ),
      enemyProjectiles: new Pool(b.maxEnemyProjectiles + 20, createEnemyProjectile),
      pickups: new Pool(b.maxGems + 200, createPickup),
      hazards: new Pool(160, createHazard),
      grid: new SpatialHashGrid(64, enemyCap),
      obstacles: obs.list,
      obstacleGrid: obs.grid,
      bosses: [],
      turrets: [],
      tornadoes: [],
      fx,
      fxWrite: 0,
      queryBuf: new Int32Array(2048),
      queryBuf2: new Int32Array(2048),
      nextEnemyId: 1,
      stats: {
        kills: 0,
        eliteKills: 0,
        bossKills: 0,
        bossesDefeated: [],
        damageDealt: 0,
        damageTaken: 0,
        minHpFraction: 1,
        gold: cfg.meta.startGold,
        xpCollected: 0,
        evolutions: [],
        weaponsUsed: new Set(),
        upgradesPicked: [],
        lastDamageSource: '',
        retiredWeapons: [],
        collisionChecks: 0,
      },
      budget: 2,
      miniBossSpawned: false,
      finalBossSpawned: false,
      finalBossDefeated: false,
      bossWarnT: 0,
      pendingBoss: null,
      bossRushIndex: 0,
      nextEndlessBoss: Infinity,
      hazardT: 0,
      mods: { xp: 1, gold: 1, enemyHp: 1, enemyDmg: 1, reward: 1, playerSpeed: 1 },
      activeEvents: [],
      eventCooldowns: {},
      eventCheckT: 12,
      pendingLevelUps: 0,
      pendingDiscovery: 0,
      killsThisTick: 0,
      eliteKillsThisTick: 0,
      xpThisTick: 0,
      firedThisTick: {},
      enemyMaxActive: 60,
      fixedDt: GAME.fixedDt,
    };
    const w = this.world;
    if (w.map.hazard) w.hazardT = w.map.hazard.from;
    addWeapon(w, char.startingWeapon, char.startingWeaponLevel ?? 1);
    this.rerolls = b.upgrade.rerolls + cfg.meta.rerolls;
    this.skips = b.upgrade.skips;
    this.banishes = b.upgrade.banishes;
    if (cfg.meta.extraChoice > 0) w.pendingLevelUps += 1;
    if (cfg.mode === 'bossRush') w.pendingLevelUps += 6;
    if (cfg.benchmark) {
      w.player.invulnT = Infinity;
      this.addBenchmarkWeapons();
    }
    this.countdown = opts.countdown ?? GAME.countdown;
    this.phase = this.countdown > 0 ? 'countdown' : 'playing';
  }

  private addBenchmarkWeapons(): void {
    const w = this.world;
    for (const id of ['shotgun', 'lightning', 'spinBlade', 'fireball', 'frostAura']) addWeapon(w, id, 5);
  }

  get time(): number {
    return this.world.time;
  }

  get remaining(): number {
    return Math.max(0, this.world.balance.matchLength - this.world.time);
  }

  get timed(): boolean {
    const m = this.world.cfg.mode;
    return m !== 'endless' && m !== 'bossRush';
  }

  /** Advance the simulation by exactly one fixed step. */
  step(input: PlayerInput): void {
    const w = this.world;
    const dt = w.fixedDt;
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) this.begin();
      return;
    }
    if (this.phase !== 'playing') return;
    if (!this.started) {
      this.begin();
      if (this.phase !== 'playing') return; // begin() opened a level-up (boss rush / extra choice)
    }
    w.tick++;
    w.time += dt;
    w.killsThisTick = 0;
    w.eliteKillsThisTick = 0;
    w.xpThisTick = 0;
    for (const k in w.firedThisTick) delete w.firedThisTick[k];

    // rebuild spatial index (bosses are tested separately)
    w.grid.clear();
    for (const e of w.enemies.items) if (e.active && !e.boss) w.grid.insert(e.poolIndex, e.x, e.y);

    updatePlayer(w, input, dt);
    updateDirector(w, dt);
    updateBossQueue(w, dt);
    updateEnemies(w, dt);
    updateBosses(w, dt);
    updateWeapons(w, dt);
    updateProjectiles(w, dt);
    updateHazards(w, dt);
    updatePickups(w, dt);
    updateEvents(w, dt);

    // batched high-frequency events
    if (w.killsThisTick > 0)
      this.bus.emit('ENEMY_KILLED', { count: w.killsThisTick, elites: w.eliteKillsThisTick });
    if (w.xpThisTick > 0) this.bus.emit('XP_COLLECTED', { amount: w.xpThisTick });
    if (this.bus.has('WEAPON_FIRED')) {
      if (Object.keys(w.firedThisTick).length > 0)
        this.bus.emit('WEAPON_FIRED', { counts: { ...w.firedThisTick } });
    }

    if (this.checkEnd()) return;
    if (w.pendingLevelUps > 0) this.openLevelUp();
  }

  private begin(): void {
    if (this.started) return;
    this.started = true;
    this.phase = 'playing';
    this.bus.emit('GAME_STARTED', { seed: this.world.cfg.seed, mode: this.world.cfg.mode });
    if (this.world.pendingLevelUps > 0) this.openLevelUp();
  }

  private checkEnd(): boolean {
    const w = this.world;
    const mode = w.cfg.mode;
    if (w.cfg.benchmark) return false;
    if (w.player.dead) {
      const outcome: MatchOutcome =
        mode === 'endless' && w.time >= w.balance.matchLength ? 'survival' : 'defeat';
      this.end(outcome);
      return true;
    }
    if (w.finalBossDefeated) {
      this.end('victory');
      return true;
    }
    if (this.timed && w.time >= w.balance.matchLength) {
      this.end('survival');
      return true;
    }
    return false;
  }

  private openLevelUp(): void {
    const w = this.world;
    const discovery = w.pendingDiscovery > 0;
    this.levelUpOptions = rollOptions(
      w,
      { banished: this.banished, newWeaponsOnly: discovery },
      w.upgradeRng,
    );
    this.phase = 'levelup';
    this.bus.emit('PLAYER_LEVEL_UP', { level: w.player.level });
  }

  private closeLevelUp(): void {
    const w = this.world;
    w.pendingLevelUps = Math.max(0, w.pendingLevelUps - 1);
    if (w.pendingDiscovery > 0) w.pendingDiscovery--;
    this.levelUpOptions = null;
    if (w.pendingLevelUps > 0) {
      this.openLevelUp();
      return;
    }
    this.phase = 'playing';
    w.player.iframes = Math.max(w.player.iframes, w.balance.player.levelUpGrace);
  }

  chooseUpgrade(index: number): boolean {
    if (this.phase !== 'levelup' || !this.levelUpOptions) return false;
    const opt = this.levelUpOptions[index];
    if (!opt) return false;
    applyOption(this.world, opt);
    this.closeLevelUp();
    return true;
  }

  reroll(): boolean {
    if (this.phase !== 'levelup' || this.rerolls <= 0) return false;
    this.rerolls--;
    const w = this.world;
    this.levelUpOptions = rollOptions(
      w,
      { banished: this.banished, newWeaponsOnly: w.pendingDiscovery > 0 },
      w.upgradeRng,
    );
    return true;
  }

  skip(): boolean {
    if (this.phase !== 'levelup' || this.skips <= 0) return false;
    this.skips--;
    this.world.stats.gold += 5;
    this.closeLevelUp();
    return true;
  }

  banish(index: number): boolean {
    if (this.phase !== 'levelup' || this.banishes <= 0 || !this.levelUpOptions) return false;
    const opt = this.levelUpOptions[index];
    if (
      !opt ||
      opt.type === 'recovery' ||
      opt.type === 'gold' ||
      opt.type === 'weaponUpgrade' ||
      opt.type === 'passiveUpgrade'
    )
      return false;
    this.banishes--;
    this.banished.add(opt.id);
    const others = this.levelUpOptions.filter((_, i) => i !== index).map((o) => o.id);
    // keep the screen's rules: a Weapon Discovery level-up only offers new weapons
    const repl = rollOptions(
      this.world,
      { banished: this.banished, newWeaponsOnly: this.world.pendingDiscovery > 0 },
      this.world.upgradeRng,
      1,
      others,
    );
    this.levelUpOptions = this.levelUpOptions.map((o, i) => (i === index ? repl[0] : o)).filter(Boolean);
    return true;
  }

  pause(reason = 'user'): void {
    if (this.phase === 'paused' || this.phase === 'ended') return;
    this.pausedFrom = this.phase;
    this.phase = 'paused';
    this.bus.emit('GAME_PAUSED', { reason });
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = this.pausedFrom;
    // fairness: never take a burst of damage the instant play resumes
    const p = this.world.player;
    p.invulnT = Math.max(p.invulnT, this.world.balance.player.resumeGrace);
    this.bus.emit('GAME_RESUMED', {});
  }

  /** Ends the match exactly once. */
  end(outcome: MatchOutcome): void {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.levelUpOptions = null;
    this.result = this.buildResult(outcome);
    this.bus.emit('GAME_ENDED', { result: this.result });
  }

  /** Abandon from the pause menu: counts as a defeat. */
  quit(): void {
    this.world.player.dead = true;
    this.world.stats.lastDamageSource = 'quit';
    this.end('defeat');
  }

  private buildResult(outcome: MatchOutcome): MatchResult {
    const w = this.world;
    const p = w.player;
    const byWeapon = new Map<string, { id: string; damage: number; kills: number; dps: number }>();
    const add = (id: string, damage: number, kills: number, since: number) => {
      const cur = byWeapon.get(id) ?? { id, damage: 0, kills: 0, dps: 0 };
      cur.damage += damage;
      cur.kills += kills;
      cur.dps = cur.damage / Math.max(1, w.time - since);
      byWeapon.set(id, cur);
    };
    for (const r of w.stats.retiredWeapons) add(r.id, r.damage, r.kills, r.acquiredAt);
    for (const wi of p.weapons) add(wi.def.id, wi.damage, wi.kills, wi.acquiredAt);
    return {
      outcome,
      perfect: outcome === 'victory' && w.stats.damageTaken === 0,
      mode: w.cfg.mode,
      character: p.char.id,
      map: w.map.id,
      difficulty: w.cfg.difficulty,
      seed: w.cfg.seed,
      time: Math.round(w.time * 100) / 100,
      kills: w.stats.kills,
      bossKills: w.stats.bossKills,
      eliteKills: w.stats.eliteKills,
      level: p.level,
      totalDamage: Math.round(w.stats.damageDealt),
      damageByWeapon: [...byWeapon.values()]
        .map((x) => ({ ...x, damage: Math.round(x.damage), dps: Math.round(x.dps * 10) / 10 }))
        .sort((a, b) => b.damage - a.damage),
      damageTaken: Math.round(w.stats.damageTaken),
      minHpFraction: w.stats.minHpFraction,
      endHpFraction: Math.max(0, p.hp) / p.maxHp,
      evolutions: [...w.stats.evolutions],
      gold: Math.round(w.stats.gold),
      xpEarned: Math.round(w.stats.xpCollected),
      weaponsUsed: [...w.stats.weaponsUsed],
      deathCause: outcome === 'defeat' ? w.stats.lastDamageSource || 'unknown' : undefined,
      upgradesPicked: [...w.stats.upgradesPicked],
      bossHpLeft: (() => {
        const fb = w.bosses.find((b) => b.boss && !b.boss.mini);
        return fb ? Math.round((fb.hp / fb.maxHp) * 1000) / 1000 : undefined;
      })(),
    } satisfies MatchResult;
  }

  dispose(): void {
    this.bus.clear();
    const w = this.world;
    w.enemies.releaseAll();
    w.projectiles.releaseAll();
    w.enemyProjectiles.releaseAll();
    w.pickups.releaseAll();
    w.hazards.releaseAll();
    w.turrets.length = 0;
    w.tornadoes.length = 0;
    w.bosses.length = 0;
  }
}
