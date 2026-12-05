// Shared, serializable game data types. Content configs (src/config) are typed against these.

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type WeaponTag = 'physical' | 'energy' | 'fire' | 'frost' | 'mechanical' | 'defense';

/** How a weapon behaves. Each kind is implemented by one routine in WeaponManager. */
export type WeaponKind =
  | 'projectile' // fires `count` bullets at targets (nearest / random / facing)
  | 'spread' // cone of pellets toward nearest enemy
  | 'boomerang' // flies out then returns to player, piercing
  | 'orbit' // blades circling the player
  | 'aura' // continuous damage field around player
  | 'strike' // instant hit on random enemies in range (lightning), optional chain
  | 'beam' // instant piercing line toward nearest enemy
  | 'meteor' // telegraphed area strikes that land after a delay
  | 'tornado' // slow wandering area that damages what it touches
  | 'drone' // companions that orbit and shoot nearest enemy
  | 'turret' // stationary deployable that shoots nearest enemy
  | 'shield'; // pulsing shield: damages + knocks back near enemies, blocks bullets

export type Targeting = 'nearest' | 'random' | 'facing' | 'strongest';

export interface StatusEffects {
  burn?: { dps: number; duration: number };
  slow?: { factor: number; duration: number };
  freezeChance?: number;
  chain?: number; // lightning bounces
}

export interface WeaponStats {
  damage: number;
  cooldown: number; // seconds
  count: number;
  speed: number; // projectile speed px/s (or orbit angular speed rad/s)
  range: number; // targeting range px
  area: number; // radius / size px
  duration: number; // seconds (projectile life / aura tick interval etc.)
  knockback: number;
  crit: number; // additive crit chance
  pierce: number; // extra enemies a projectile may pass through
  spread?: number; // radians for spread weapons
}

export interface WeaponDef {
  id: string;
  kind: WeaponKind;
  tags: WeaponTag[];
  targeting: Targeting;
  rarity: Rarity;
  icon: string;
  color: string;
  base: WeaponStats;
  status?: StatusEffects;
  /** Deltas applied cumulatively for levels 2..maxLevel */
  levels: Partial<WeaponStats>[];
  evolved?: boolean;
  /** projectile explodes on impact with this radius */
  explode?: number;
}

export interface EvolutionRecipe {
  id: string;
  weapon: string;
  passive: string;
  result: string;
  /** Weapon level required (defaults to weapon max level) */
  weaponLevel?: number;
}

export type PassiveStat =
  | 'might'
  | 'attackSpeed'
  | 'cooldown'
  | 'crit'
  | 'critDamage'
  | 'moveSpeed'
  | 'maxHp'
  | 'regen'
  | 'armor'
  | 'area'
  | 'projSpeed'
  | 'amount'
  | 'magnet'
  | 'growth'
  | 'luck'
  | 'duration'
  | 'energy'
  | 'mechanical';

export interface PassiveDef {
  id: string;
  stat: PassiveStat;
  perLevel: number;
  maxLevel: number;
  rarity: Rarity;
  icon: string;
}

export type SkillKind =
  'heal' | 'bulletRing' | 'turret' | 'pulse' | 'blink' | 'flameBurst' | 'invulnerable' | 'frostNova';

export interface SkillConfig {
  kind: SkillKind;
  cooldown: number;
  power: number;
  radius: number;
  duration: number;
}

export interface UnlockCondition {
  type: 'default' | 'coins' | 'achievement' | 'accountLevel';
  value?: number;
  achievement?: string;
}

export interface CharacterDef {
  id: string;
  color: string;
  accent: string;
  startingWeapon: string;
  startingWeaponLevel?: number;
  baseHp: number;
  moveSpeed: number;
  attackMod: number; // multiplier to damage
  defenseMod: number; // flat armor
  critChance: number;
  pickupRadius: number;
  /** Per-tag damage bonuses (e.g. engineer: mechanical +25%) */
  tagBonus?: Partial<Record<WeaponTag, number>>;
  cooldownMod?: number; // multiplier to weapon cooldowns
  skill: SkillConfig;
  unlock: UnlockCondition;
}

export type EnemyBehavior =
  'chase' | 'ranged' | 'charger' | 'exploder' | 'summoner' | 'shield' | 'trailIce' | 'trailToxic';

export interface EnemyDef {
  id: string;
  hp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  attackRange: number;
  radius: number;
  xp: number;
  cost: number; // spawn budget cost
  behavior: EnemyBehavior;
  color: string;
  accent: string;
  knockbackResist: number; // 0..1
  /** Frontal damage reduction for shield behaviour, resistance to slow etc. */
  resist?: { front?: number; slow?: number; burn?: number };
  goldChance: number;
}

export type BossPattern =
  | { kind: 'fan'; bullets: number; arc: number; speed: number; damage: number }
  | { kind: 'ring'; bullets: number; speed: number; damage: number; waves: number }
  | { kind: 'summon'; enemy: string; count: number }
  | { kind: 'charge'; speed: number; damage: number; distance: number }
  | { kind: 'zones'; count: number; radius: number; damage: number; linger: number; zone: HazardKind }
  | { kind: 'laser'; beams: number; length: number; damage: number; rotate: number };

export interface BossPhase {
  hpThreshold: number; // phase active while hp fraction <= threshold (first phase uses 1)
  speedMult: number;
  recoveryMult: number;
  patterns: BossPattern[];
}

export interface BossDef {
  id: string;
  hp: number;
  speed: number;
  radius: number;
  contactDamage: number;
  color: string;
  accent: string;
  telegraph: number; // base telegraph time seconds
  recovery: number;
  phases: BossPhase[];
}

export type HazardKind = 'toxic' | 'ice' | 'fire' | 'laser' | 'meteor' | 'explosion';

export interface StageConfig {
  start: number; // seconds
  budgetPerSec: number;
  maxActive: number;
  table: Record<string, number>; // enemyId -> weight
  eliteChance: number;
  horde?: boolean; // spawn in clustered waves from one direction
}

export interface MapDef {
  id: string;
  ground: string;
  ground2: string;
  decor: string;
  obstacleColor: string;
  obstacleTop: string;
  size: number; // square arena half-size
  obstacleCount: number;
  friction: number; // 1 = instant control, lower = icy
  boss: string;
  miniBoss: string;
  hazard?: { kind: HazardKind; every: number; from: number; radius: number; damage: number };
  rewardMult: number;
  musicRoot: number; // semitone offset for procedural music
  enemyBias?: Record<string, number>; // multiplies stage table weights
  unlock: UnlockCondition;
}

export type GameModeId = 'classic' | 'endless' | 'daily' | 'bossRush' | 'oneWeapon' | 'hardcore';
export type DifficultyId = 'easy' | 'normal' | 'hard';

export interface MatchConfig {
  mode: GameModeId;
  character: string;
  map: string;
  difficulty: DifficultyId;
  seed: number;
  /** permanent upgrades applied (disabled in fair modes) */
  meta: MetaBonuses;
  /** Benchmark: hold a constant enemy count, player invulnerable */
  benchmark?: { enemies: number; projectiles: number };
  /** Daily challenge restrictions */
  bannedWeapons?: string[];
}

export interface MetaBonuses {
  maxHp: number;
  pickup: number;
  rerolls: number;
  startGold: number;
  extraChoice: number; // starting weapon option: grants a free weapon level-up at start
}

export type MatchOutcome = 'victory' | 'survival' | 'defeat';

export interface MatchResult {
  outcome: MatchOutcome;
  perfect: boolean;
  mode: GameModeId;
  character: string;
  map: string;
  difficulty: DifficultyId;
  seed: number;
  time: number;
  kills: number;
  bossKills: number;
  eliteKills: number;
  level: number;
  totalDamage: number;
  damageByWeapon: { id: string; damage: number; kills: number; dps: number }[];
  damageTaken: number;
  minHpFraction: number;
  endHpFraction: number;
  evolutions: string[];
  gold: number;
  xpEarned: number;
  weaponsUsed: string[];
  deathCause?: string;
  upgradesPicked: string[];
  /** remaining HP fraction of the final boss if it was alive at the end */
  bossHpLeft?: number;
}
