import type {
  BossDef,
  BossPattern,
  CharacterDef,
  EnemyDef,
  HazardKind,
  MapDef,
  MatchConfig,
  PassiveDef,
  StatusEffects,
  WeaponDef,
  WeaponStats,
} from '../../types/game';
import type { Balance } from '../../config/balance.config';
import type { EliteAffix } from '../../config/enemies.config';
import { Pool, type Poolable } from '../pooling/Pool';
import { SpatialHashGrid } from '../spatial/SpatialHashGrid';
import { Rng } from '../core/rng';
import type { EventBus } from '../core/EventBus';
import type { RandomEventId } from '../../config/events.config';

export const HIT_SLOTS = 10; // per-enemy hit timers: 6 weapons + skill + turret + hazards
export const SLOT_SKILL = 7;
export const SLOT_TURRET = 8;
export const SLOT_ENV = 9;
export const MAX_NORMAL_ENEMY_RADIUS = 32;

export interface Enemy extends Poolable {
  id: number;
  def: EnemyDef;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  kbx: number;
  kby: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  atkT: number;
  slowT: number;
  slowF: number;
  frozenT: number;
  burnT: number;
  burnDps: number;
  burnSrc: WeaponInstance | null;
  flash: number;
  elite: boolean;
  affix: EliteAffix | null;
  boss: BossState | null;
  state: number; // AI state: 0 move, 1 telegraph, 2 attack, 3 recover
  stateT: number;
  dirX: number;
  dirY: number;
  trailT: number;
  facing: number;
  hitT: Float64Array;
  dying: boolean;
  lastSource: string;
}

export interface BossState {
  def: BossDef;
  mini: boolean;
  phase: number;
  mode: 'intro' | 'chase' | 'telegraph' | 'attack' | 'recovery' | 'transition' | 'defeated';
  t: number;
  pattern: BossPattern | null;
  patternIndex: number;
  aimX: number;
  aimY: number;
  aimAngle: number;
  wavesLeft: number;
  chargeLeft: number;
  zoneTargets: { x: number; y: number }[];
}

export interface Projectile extends Poolable {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  crit: number;
  pierce: number;
  life: number;
  t: number;
  knockback: number;
  weapon: WeaponInstance | null;
  slot: number;
  mode: 0 | 1 | 2; // 0 bullet, 1 boomerang out, 2 boomerang return
  speed: number;
  explode: number;
  status: StatusEffects | undefined;
  hitIds: number[];
  color: string;
}

export interface EnemyProjectile extends Poolable {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  life: number;
  source: string;
  reflected: boolean;
}

export type PickupKind = 'gem' | 'gold' | 'heal' | 'magnet' | 'chest' | 'supply';

export interface Pickup extends Poolable {
  kind: PickupKind;
  x: number;
  y: number;
  value: number;
  pulled: boolean;
  vx: number;
  vy: number;
  t: number;
}

export interface Hazard extends Poolable {
  kind: HazardKind;
  owner: 'enemy' | 'player' | 'neutral';
  x: number;
  y: number;
  x2: number;
  y2: number;
  line: boolean;
  r: number;
  delay: number; // telegraph remaining
  totalDelay: number;
  life: number; // active lifetime after landing
  damage: number;
  tickT: number;
  once: boolean;
  fired: boolean;
  weapon: WeaponInstance | null;
  status: StatusEffects | undefined;
  knockback: number;
  source: string;
  slow: number;
}

export interface WeaponInstance {
  def: WeaponDef;
  level: number;
  slot: number;
  cd: number;
  stats: WeaponStats;
  angle: number;
  damage: number;
  kills: number;
  acquiredAt: number;
  drones: { x: number; y: number; cd: number }[];
  burst: number;
}

export interface PassiveInstance {
  def: PassiveDef;
  level: number;
}

export interface Turret {
  x: number;
  y: number;
  life: number;
  cd: number;
  weapon: WeaponInstance | null; // null = engineer skill turret
  damage: number;
  range: number;
  fireRate: number;
  angle: number;
}

export interface Tornado {
  x: number;
  y: number;
  dx: number;
  dy: number;
  life: number;
  turnT: number;
  weapon: WeaponInstance;
}

export interface PlayerStats {
  might: number;
  cdMult: number;
  crit: number;
  critDamage: number;
  moveSpeed: number;
  maxHp: number;
  regen: number;
  armor: number;
  area: number;
  projSpeed: number;
  amount: number;
  magnet: number;
  growth: number;
  luck: number;
  duration: number;
  energy: number;
  mechanical: number;
  skillCdMult: number;
}

export interface Player {
  char: CharacterDef;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  facingX: number;
  facingY: number;
  iframes: number;
  invulnT: number;
  hurtFlash: number;
  level: number;
  xp: number;
  xpNext: number;
  stats: PlayerStats;
  weapons: WeaponInstance[];
  passives: PassiveInstance[];
  skillCd: number;
  skillActiveT: number;
  slowT: number;
  dead: boolean;
  moving: boolean;
}

export interface Obstacle {
  x: number;
  y: number;
  r: number;
  seed: number;
}

/** Visual effect record written by the simulation and drained by the renderer (ring buffer, no allocation). */
export type FxType =
  | 'dmg'
  | 'crit'
  | 'death'
  | 'hit'
  | 'bolt'
  | 'chain'
  | 'beam'
  | 'explosion'
  | 'pulse'
  | 'levelup'
  | 'evolve'
  | 'pickup'
  | 'spawn'
  | 'heal'
  | 'blink'
  | 'bossDeath'
  | 'shoot'
  | 'playerHit'
  | 'nova';

export interface FxRecord {
  type: FxType;
  x: number;
  y: number;
  x2: number;
  y2: number;
  value: number;
  color: string;
}

export const FX_CAPACITY = 4096;

export interface ActiveEvent {
  id: RandomEventId;
  remaining: number;
  duration: number;
  tick: number;
}

export interface MatchStats {
  kills: number;
  eliteKills: number;
  bossKills: number;
  bossesDefeated: string[];
  damageDealt: number;
  damageTaken: number;
  minHpFraction: number;
  gold: number;
  xpCollected: number;
  evolutions: string[];
  weaponsUsed: Set<string>;
  upgradesPicked: string[];
  lastDamageSource: string;
  retiredWeapons: { id: string; damage: number; kills: number; acquiredAt: number }[];
  collisionChecks: number;
}

export interface World {
  cfg: MatchConfig;
  balance: Balance;
  map: MapDef;
  bus: EventBus;
  time: number; // effective match time (only advances while playing)
  tick: number;
  rng: Rng; // combat/drops
  spawnRng: Rng;
  upgradeRng: Rng;
  eventRng: Rng;
  player: Player;
  enemies: Pool<Enemy>;
  projectiles: Pool<Projectile>;
  enemyProjectiles: Pool<EnemyProjectile>;
  pickups: Pool<Pickup>;
  hazards: Pool<Hazard>;
  grid: SpatialHashGrid;
  obstacles: Obstacle[];
  obstacleGrid: Map<number, Obstacle[]>;
  bosses: Enemy[];
  turrets: Turret[];
  tornadoes: Tornado[];
  fx: FxRecord[];
  fxWrite: number;
  queryBuf: Int32Array;
  queryBuf2: Int32Array;
  nextEnemyId: number;
  stats: MatchStats;
  // director
  budget: number;
  miniBossSpawned: boolean;
  finalBossSpawned: boolean;
  finalBossDefeated: boolean;
  bossWarnT: number;
  pendingBoss: { def: BossDef; mini: boolean; hpMult: number } | null;
  bossRushIndex: number;
  nextEndlessBoss: number;
  hazardT: number;
  // modifiers from random events
  mods: { xp: number; gold: number; enemyHp: number; enemyDmg: number; reward: number; playerSpeed: number };
  activeEvents: ActiveEvent[];
  eventCooldowns: Partial<Record<RandomEventId, number>>;
  eventCheckT: number;
  // level-up
  pendingLevelUps: number;
  pendingDiscovery: number;
  // batched counters (flushed once per tick)
  killsThisTick: number;
  eliteKillsThisTick: number;
  xpThisTick: number;
  firedThisTick: Record<string, number>;
  enemyMaxActive: number;
  fixedDt: number;
}

export function emitFx(
  w: World,
  type: FxType,
  x: number,
  y: number,
  value = 0,
  color = '',
  x2 = 0,
  y2 = 0,
): void {
  const r = w.fx[w.fxWrite % FX_CAPACITY];
  r.type = type;
  r.x = x;
  r.y = y;
  r.x2 = x2;
  r.y2 = y2;
  r.value = value;
  r.color = color;
  w.fxWrite++;
}

export function createEnemy(i: number): Enemy {
  return {
    active: false,
    poolIndex: i,
    id: 0,
    def: null as unknown as EnemyDef,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    kbx: 0,
    kby: 0,
    r: 10,
    hp: 1,
    maxHp: 1,
    speed: 0,
    damage: 0,
    atkT: 0,
    slowT: 0,
    slowF: 1,
    frozenT: 0,
    burnT: 0,
    burnDps: 0,
    burnSrc: null,
    flash: 0,
    elite: false,
    affix: null,
    boss: null,
    state: 0,
    stateT: 0,
    dirX: 0,
    dirY: 0,
    trailT: 0,
    facing: 0,
    hitT: new Float64Array(HIT_SLOTS),
    dying: false,
    lastSource: '',
  };
}

export function createProjectile(i: number): Projectile {
  return {
    active: false,
    poolIndex: i,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    r: 4,
    damage: 0,
    crit: 0,
    pierce: 0,
    life: 0,
    t: 0,
    knockback: 0,
    weapon: null,
    slot: 0,
    mode: 0,
    speed: 0,
    explode: 0,
    status: undefined,
    hitIds: [],
    color: '#fff',
  };
}

export function createEnemyProjectile(i: number): EnemyProjectile {
  return {
    active: false,
    poolIndex: i,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    r: 7,
    damage: 0,
    life: 0,
    source: '',
    reflected: false,
  };
}

export function createPickup(i: number): Pickup {
  return {
    active: false,
    poolIndex: i,
    kind: 'gem',
    x: 0,
    y: 0,
    value: 0,
    pulled: false,
    vx: 0,
    vy: 0,
    t: 0,
  };
}

export function createHazard(i: number): Hazard {
  return {
    active: false,
    poolIndex: i,
    kind: 'toxic',
    owner: 'enemy',
    x: 0,
    y: 0,
    x2: 0,
    y2: 0,
    line: false,
    r: 0,
    delay: 0,
    totalDelay: 0,
    life: 0,
    damage: 0,
    tickT: 0,
    once: false,
    fired: false,
    weapon: null,
    status: undefined,
    knockback: 0,
    source: '',
    slow: 1,
  };
}
