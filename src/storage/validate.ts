import { CHARACTER_BY_ID } from '../config/characters.config';
import { MAP_BY_ID } from '../config/maps.config';
import { MODES } from '../config/game.config';
import { ACHIEVEMENTS, EMPTY_LIFETIME, type LifetimeStats } from '../config/achievements.config';
import {
  defaultSave,
  defaultSettings,
  emptyAnalytics,
  SAVE_VERSION,
  type Analytics,
  type Best,
  type Language,
  type MatchSummary,
  type SaveData,
  type Settings,
} from './schema';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, d: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d: string, allowed?: readonly string[]) =>
  typeof v === 'string' && v.length < 200 && (!allowed || allowed.includes(v)) ? v : d;
const strArr = (v: unknown, max = 500) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length < 100).slice(0, max) : [];
const numRecord = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!isObj(v)) return out;
  for (const [k, x] of Object.entries(v))
    if (k.length < 100 && typeof x === 'number' && Number.isFinite(x) && x >= 0) out[k] = x;
  return out;
};

const OUTCOMES = ['victory', 'survival', 'defeat'] as const;
const MODE_IDS = MODES.map((m) => m.id);
const DIFFS = ['easy', 'normal', 'hard'] as const;

function settings(v: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(v)) return d;
  return {
    language: str(v.language, d.language, ['en', 'zh-TW']) as Language,
    musicVolume: num(v.musicVolume, d.musicVolume, 0, 1),
    sfxVolume: num(v.sfxVolume, d.sfxVolume, 0, 1),
    muted: bool(v.muted, d.muted),
    damageNumbers: bool(v.damageNumbers, d.damageNumbers),
    screenShake: bool(v.screenShake, d.screenShake),
    particleDensity: num(v.particleDensity, d.particleDensity, 0, 1),
    flashIntensity: num(v.flashIntensity, d.flashIntensity, 0, 1),
    reducedMotion: bool(v.reducedMotion, d.reducedMotion),
    quality: str(v.quality, d.quality, ['auto', 'low', 'medium', 'high']) as Settings['quality'],
    joystick: str(v.joystick, d.joystick, ['floating', 'fixed']) as Settings['joystick'],
    showFps: bool(v.showFps, d.showFps),
  };
}

function best(v: unknown): Best | null {
  if (!isObj(v)) return null;
  return {
    time: num(v.time, 0),
    kills: num(v.kills, 0),
    outcome: str(v.outcome, 'defeat', OUTCOMES) as Best['outcome'],
    at: num(v.at, 0),
  };
}

function lifetime(v: unknown): LifetimeStats {
  const d = structuredClone(EMPTY_LIFETIME);
  if (!isObj(v)) return d;
  return {
    matches: num(v.matches, 0),
    kills: num(v.kills, 0),
    victories: num(v.victories, 0),
    survivalClears: num(v.survivalClears, 0),
    bossKills: num(v.bossKills, 0),
    bossesDefeated: strArr(v.bossesDefeated),
    weaponsSeen: strArr(v.weaponsSeen),
    evolutionsSeen: strArr(v.evolutionsSeen),
    droneKills: num(v.droneKills, 0),
    bestTime: num(v.bestTime, 0),
    totalPlayTime: num(v.totalPlayTime, 0),
  };
}

function analytics(v: unknown): Analytics {
  const d = emptyAnalytics();
  if (!isObj(v)) return d;
  const bossStats: Analytics['bossStats'] = {};
  if (isObj(v.bossStats))
    for (const [k, x] of Object.entries(v.bossStats))
      if (isObj(x)) bossStats[k] = { attempts: num(x.attempts, 0), clears: num(x.clears, 0) };
  const oc = isObj(v.outcomes) ? v.outcomes : {};
  return {
    pickCounts: numRecord(v.pickCounts),
    offerCounts: numRecord(v.offerCounts),
    weaponDamage: numRecord(v.weaponDamage),
    deathTimes: Array.isArray(v.deathTimes)
      ? v.deathTimes.filter((x) => typeof x === 'number' && Number.isFinite(x)).slice(-200)
      : [],
    deathCauses: numRecord(v.deathCauses),
    characterCounts: numRecord(v.characterCounts),
    bossStats,
    outcomes: { victory: num(oc.victory, 0), survival: num(oc.survival, 0), defeat: num(oc.defeat, 0) },
    levels: Array.isArray(v.levels)
      ? v.levels.filter((x) => typeof x === 'number' && Number.isFinite(x)).slice(-200)
      : [],
    evolutions: num(v.evolutions, 0),
    replays: num(v.replays, 0),
  };
}

function summary(v: unknown): MatchSummary | null {
  if (!isObj(v)) return null;
  return {
    at: num(v.at, 0),
    mode: str(v.mode, 'classic', MODE_IDS) as MatchSummary['mode'],
    character: str(v.character, 'rookie'),
    map: str(v.map, 'city'),
    difficulty: str(v.difficulty, 'normal', DIFFS) as MatchSummary['difficulty'],
    outcome: str(v.outcome, 'defeat', OUTCOMES) as MatchSummary['outcome'],
    time: num(v.time, 0),
    kills: num(v.kills, 0),
    level: num(v.level, 1),
    coins: num(v.coins, 0),
  };
}

/**
 * Validates and sanitizes untrusted save data (localStorage or an imported file).
 * Unknown keys are dropped; invalid values fall back to defaults. Never throws.
 */
export function sanitizeSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (!isObj(raw)) return d;
  const achievements: SaveData['achievements'] = {};
  const validAch = new Set(ACHIEVEMENTS.map((a) => a.id));
  if (isObj(raw.achievements))
    for (const [k, x] of Object.entries(raw.achievements))
      if (validAch.has(k) && isObj(x)) achievements[k] = { at: num(x.at, 0) };
  const metaLevels: Record<string, number> = {};
  for (const [k, x] of Object.entries(numRecord(raw.metaLevels))) metaLevels[k] = Math.floor(Math.min(10, x));
  const pb: SaveData['personalBest'] = {};
  if (isObj(raw.personalBest))
    for (const [k, x] of Object.entries(raw.personalBest))
      if (MODE_IDS.includes(k as never)) {
        const b = best(x);
        if (b) pb[k] = b;
      }
  const daily: SaveData['daily'] = {};
  if (isObj(raw.daily))
    for (const [k, x] of Object.entries(raw.daily).slice(-60))
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
        const b = best(x);
        if (b) daily[k] = b;
      }
  return {
    version: SAVE_VERSION,
    settings: settings(raw.settings),
    selectedCharacter: CHARACTER_BY_ID[str(raw.selectedCharacter, 'rookie')]
      ? str(raw.selectedCharacter, 'rookie')
      : 'rookie',
    selectedMap: MAP_BY_ID[str(raw.selectedMap, 'city')] ? str(raw.selectedMap, 'city') : 'city',
    selectedMode: str(raw.selectedMode, 'classic', MODE_IDS) as SaveData['selectedMode'],
    selectedDifficulty: str(raw.selectedDifficulty, 'normal', DIFFS) as SaveData['selectedDifficulty'],
    accountXp: num(raw.accountXp, 0),
    coins: Math.floor(num(raw.coins, 0, 0, 1e9)),
    purchasedCharacters: strArr(raw.purchasedCharacters).filter((c) => CHARACTER_BY_ID[c]),
    metaLevels,
    achievements,
    lifetime: lifetime(raw.lifetime),
    history: (Array.isArray(raw.history) ? raw.history : [])
      .map(summary)
      .filter((x): x is MatchSummary => !!x)
      .slice(-30),
    personalBest: pb,
    daily,
    analytics: analytics(raw.analytics),
  };
}

/** Version migrations. Each step upgrades one version. */
export function migrate(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  let v = num(raw.version, 1);
  const o: Obj = { ...raw };
  if (v < 2) {
    // v1 stored `gold` instead of `coins` and had no analytics / meta upgrades
    if (typeof o.gold === 'number' && o.coins === undefined) o.coins = o.gold;
    delete o.gold;
    o.analytics = o.analytics ?? emptyAnalytics();
    o.metaLevels = o.metaLevels ?? {};
    v = 2;
  }
  o.version = v;
  return o;
}
