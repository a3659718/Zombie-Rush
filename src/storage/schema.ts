import type { DifficultyId, GameModeId, MatchOutcome } from '../types/game';
import { EMPTY_LIFETIME, type LifetimeStats } from '../config/achievements.config';
import type { JoystickMode } from '../game/input/InputManager';

export const SAVE_VERSION = 2;
export type Language = 'en' | 'zh-TW';

export interface Settings {
  language: Language;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  damageNumbers: boolean;
  screenShake: boolean;
  particleDensity: number;
  flashIntensity: number;
  reducedMotion: boolean;
  quality: 'auto' | 'low' | 'medium' | 'high';
  joystick: JoystickMode;
  showFps: boolean;
}

export interface MatchSummary {
  at: number;
  mode: GameModeId;
  character: string;
  map: string;
  difficulty: DifficultyId;
  outcome: MatchOutcome;
  time: number;
  kills: number;
  level: number;
  coins: number;
}

export interface Best {
  time: number;
  kills: number;
  outcome: MatchOutcome;
  at: number;
}

export interface Analytics {
  pickCounts: Record<string, number>;
  offerCounts: Record<string, number>;
  weaponDamage: Record<string, number>;
  deathTimes: number[];
  deathCauses: Record<string, number>;
  characterCounts: Record<string, number>;
  bossStats: Record<string, { attempts: number; clears: number }>;
  outcomes: Record<MatchOutcome, number>;
  levels: number[];
  evolutions: number;
  replays: number;
}

export interface SaveData {
  version: number;
  settings: Settings;
  selectedCharacter: string;
  selectedMap: string;
  selectedMode: GameModeId;
  selectedDifficulty: DifficultyId;
  accountXp: number;
  coins: number;
  purchasedCharacters: string[];
  metaLevels: Record<string, number>;
  achievements: Record<string, { at: number }>;
  lifetime: LifetimeStats;
  history: MatchSummary[];
  personalBest: Partial<Record<string, Best>>;
  daily: Record<string, Best>;
  analytics: Analytics;
}

export function defaultSettings(lang: Language = 'en'): Settings {
  return {
    language: lang,
    musicVolume: 0.5,
    sfxVolume: 0.7,
    muted: false,
    damageNumbers: true,
    screenShake: true,
    particleDensity: 1,
    flashIntensity: 1,
    reducedMotion: false,
    quality: 'auto',
    joystick: 'floating',
    showFps: false,
  };
}

export function emptyAnalytics(): Analytics {
  return {
    pickCounts: {},
    offerCounts: {},
    weaponDamage: {},
    deathTimes: [],
    deathCauses: {},
    characterCounts: {},
    bossStats: {},
    outcomes: { victory: 0, survival: 0, defeat: 0 },
    levels: [],
    evolutions: 0,
    replays: 0,
  };
}

export function defaultSave(lang: Language = 'en'): SaveData {
  return {
    version: SAVE_VERSION,
    settings: defaultSettings(lang),
    selectedCharacter: 'rookie',
    selectedMap: 'city',
    selectedMode: 'classic',
    selectedDifficulty: 'normal',
    accountXp: 0,
    coins: 0,
    purchasedCharacters: [],
    metaLevels: {},
    achievements: {},
    lifetime: structuredClone(EMPTY_LIFETIME),
    history: [],
    personalBest: {},
    daily: {},
    analytics: emptyAnalytics(),
  };
}
