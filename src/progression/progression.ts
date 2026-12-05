import { ACHIEVEMENTS } from '../config/achievements.config';
import { CHARACTERS, CHARACTER_BY_ID } from '../config/characters.config';
import { accountLevelFromXp, META_UPGRADES, MODES, NO_META } from '../config/game.config';
import { MAPS, MAP_BY_ID } from '../config/maps.config';
import { DEFAULT_BALANCE } from '../config/balance.config';
import { BASE_WEAPONS } from '../config/weapons.config';
import type {
  CharacterDef,
  GameModeId,
  MapDef,
  MatchConfig,
  MatchResult,
  MetaBonuses,
  UnlockCondition,
} from '../types/game';
import { hashString, Rng } from '../game/core/rng';
import type { SaveData } from '../storage/schema';

export function accountLevel(s: SaveData): number {
  return accountLevelFromXp(s.accountXp);
}

export function conditionMet(s: SaveData, u: UnlockCondition, id?: string): boolean {
  switch (u.type) {
    case 'default':
      return true;
    case 'coins':
      return !!id && s.purchasedCharacters.includes(id);
    case 'achievement':
      return !!u.achievement && !!s.achievements[u.achievement];
    case 'accountLevel':
      return accountLevel(s) >= (u.value ?? 1);
  }
}

export function isCharacterUnlocked(s: SaveData, c: CharacterDef): boolean {
  return conditionMet(s, c.unlock, c.id);
}

export function isMapUnlocked(s: SaveData, m: MapDef): boolean {
  return conditionMet(s, m.unlock);
}

export function isModeUnlocked(s: SaveData, mode: GameModeId): boolean {
  const m = MODES.find((x) => x.id === mode);
  if (!m) return false;
  return m.unlock.type === 'default' || !!(m.unlock.achievement && s.achievements[m.unlock.achievement]);
}

export function metaBonuses(s: SaveData): MetaBonuses {
  const out: MetaBonuses = { ...NO_META };
  for (const m of META_UPGRADES) out[m.id] = (s.metaLevels[m.id] ?? 0) * m.perLevel;
  return out;
}

/** UTC date key, so every player worldwide shares the same daily seed. */
export function dailyKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function dailyConfig(
  key = dailyKey(),
): Pick<MatchConfig, 'seed' | 'character' | 'map' | 'bannedWeapons' | 'difficulty'> {
  const seed = hashString(`zr180-daily-${key}`);
  const rng = new Rng(seed);
  const character = rng.pick(CHARACTERS).id;
  const map = rng.pick(MAPS).id;
  const startWeapon = CHARACTER_BY_ID[character].startingWeapon;
  const pool = BASE_WEAPONS.map((w) => w.id).filter((id) => id !== startWeapon);
  rng.shuffle(pool);
  return { seed, character, map, bannedWeapons: pool.slice(0, 3), difficulty: 'normal' };
}

export interface MatchRewards {
  coins: number;
  accountXp: number;
  newAchievements: string[];
  achievementCoins: number;
  newBest: boolean;
  levelBefore: number;
  levelAfter: number;
}

const OUTCOME_BONUS = { victory: 120, survival: 60, defeat: 0 } as const;

export function computeCoins(r: MatchResult): number {
  const map = MAP_BY_ID[r.map];
  const diff = DEFAULT_BALANCE.difficulty[r.difficulty];
  const base = r.gold + OUTCOME_BONUS[r.outcome] + Math.floor(r.kills / 25) + r.bossKills * 20;
  const modeMult = r.mode === 'hardcore' ? 1.5 : r.mode === 'daily' ? 1.2 : 1;
  return Math.round(base * (map?.rewardMult ?? 1) * diff.reward * modeMult);
}

export function computeAccountXp(r: MatchResult): number {
  return Math.round(
    r.kills / 4 +
      r.time / 2 +
      (r.outcome === 'victory' ? 100 : r.outcome === 'survival' ? 50 : 0) +
      r.evolutions.length * 20,
  );
}

/**
 * Applies a finished match to the save: rewards, lifetime stats, records, analytics and
 * achievements. Idempotency is the caller's job (each result is applied exactly once);
 * achievement rewards can never be granted twice because unlocked ids are skipped.
 */
export function applyMatchResult(s: SaveData, r: MatchResult, offered: string[] = []): MatchRewards {
  const levelBefore = accountLevel(s);
  const coins = computeCoins(r);
  const xp = computeAccountXp(r);
  s.coins += coins;
  s.accountXp += xp;

  const L = s.lifetime;
  L.matches++;
  L.kills += r.kills;
  if (r.outcome === 'victory') L.victories++;
  if (r.outcome === 'survival') L.survivalClears++;
  L.bossKills += r.bossKills;
  if (
    r.outcome === 'victory' &&
    r.mode !== 'bossRush' &&
    MAP_BY_ID[r.map] &&
    !L.bossesDefeated.includes(MAP_BY_ID[r.map].boss)
  )
    L.bossesDefeated.push(MAP_BY_ID[r.map].boss);
  for (const w of r.weaponsUsed) if (!L.weaponsSeen.includes(w)) L.weaponsSeen.push(w);
  for (const e of r.evolutions) if (!L.evolutionsSeen.includes(e)) L.evolutionsSeen.push(e);
  L.droneKills += r.damageByWeapon
    .filter((d) => ['combatDrone', 'droneLegion', 'autoTurret'].includes(d.id))
    .reduce((n, d) => n + d.kills, 0);
  L.bestTime = Math.max(L.bestTime, r.time);
  L.totalPlayTime += r.time;

  // personal best per mode: better outcome first, then longer time, then kills
  const rank = { defeat: 0, survival: 1, victory: 2 } as const;
  const prev = s.personalBest[r.mode];
  const better =
    !prev ||
    rank[r.outcome] > rank[prev.outcome] ||
    (rank[r.outcome] === rank[prev.outcome] &&
      (r.outcome === 'victory' ? r.time < prev.time : r.time > prev.time)) ||
    (rank[r.outcome] === rank[prev.outcome] && r.time === prev.time && r.kills > prev.kills);
  if (better) s.personalBest[r.mode] = { time: r.time, kills: r.kills, outcome: r.outcome, at: Date.now() };
  if (r.mode === 'daily') {
    const k = dailyKey();
    const d = s.daily[k];
    if (!d || rank[r.outcome] > rank[d.outcome] || (rank[r.outcome] === rank[d.outcome] && r.kills > d.kills))
      s.daily[k] = { time: r.time, kills: r.kills, outcome: r.outcome, at: Date.now() };
  }

  s.history.push({
    at: Date.now(),
    mode: r.mode,
    character: r.character,
    map: r.map,
    difficulty: r.difficulty,
    outcome: r.outcome,
    time: r.time,
    kills: r.kills,
    level: r.level,
    coins,
  });
  if (s.history.length > 30) s.history = s.history.slice(-30);

  // local developer analytics (this device only)
  const A = s.analytics;
  for (const id of r.upgradesPicked) A.pickCounts[id] = (A.pickCounts[id] ?? 0) + 1;
  for (const id of offered) A.offerCounts[id] = (A.offerCounts[id] ?? 0) + 1;
  for (const d of r.damageByWeapon) A.weaponDamage[d.id] = (A.weaponDamage[d.id] ?? 0) + d.damage;
  if (r.outcome === 'defeat') {
    A.deathTimes.push(Math.round(r.time));
    if (A.deathTimes.length > 200) A.deathTimes.shift();
    const c = r.deathCause ?? 'unknown';
    A.deathCauses[c] = (A.deathCauses[c] ?? 0) + 1;
  }
  A.characterCounts[r.character] = (A.characterCounts[r.character] ?? 0) + 1;
  const boss = MAP_BY_ID[r.map]?.boss;
  if (boss && r.mode !== 'bossRush' && (r.time >= DEFAULT_BALANCE.bossAt || r.outcome === 'victory')) {
    const b = (A.bossStats[boss] ??= { attempts: 0, clears: 0 });
    b.attempts++;
    if (r.outcome === 'victory') b.clears++;
  }
  A.outcomes[r.outcome]++;
  A.levels.push(r.level);
  if (A.levels.length > 200) A.levels.shift();
  A.evolutions += r.evolutions.length;

  const newAchievements: string[] = [];
  let achievementCoins = 0;
  for (const a of ACHIEVEMENTS) {
    if (s.achievements[a.id]) continue;
    if (a.progress(L, r) >= 1) {
      s.achievements[a.id] = { at: Date.now() };
      s.coins += a.reward;
      achievementCoins += a.reward;
      newAchievements.push(a.id);
    }
  }
  return {
    coins,
    accountXp: xp,
    newAchievements,
    achievementCoins,
    newBest: better,
    levelBefore,
    levelAfter: accountLevel(s),
  };
}

export function buyCharacter(s: SaveData, id: string): boolean {
  const c = CHARACTER_BY_ID[id];
  if (!c || c.unlock.type !== 'coins' || s.purchasedCharacters.includes(id)) return false;
  const cost = c.unlock.value ?? 0;
  if (s.coins < cost) return false;
  s.coins -= cost;
  s.purchasedCharacters.push(id);
  return true;
}

export function buyMeta(s: SaveData, id: string): boolean {
  const m = META_UPGRADES.find((x) => x.id === id);
  if (!m) return false;
  const lvl = s.metaLevels[id] ?? 0;
  if (lvl >= m.maxLevel) return false;
  const cost = m.cost(lvl);
  if (s.coins < cost) return false;
  s.coins -= cost;
  s.metaLevels[id] = lvl + 1;
  return true;
}

export function buildMatchConfig(s: SaveData, overrides: Partial<MatchConfig> = {}): MatchConfig {
  const mode = overrides.mode ?? s.selectedMode;
  const modeDef = MODES.find((m) => m.id === mode)!;
  if (mode === 'daily') {
    return { mode, ...dailyConfig(), meta: NO_META, ...overrides };
  }
  return {
    mode,
    character: s.selectedCharacter,
    map: s.selectedMap,
    difficulty: mode === 'hardcore' ? 'hard' : s.selectedDifficulty,
    seed: (Math.random() * 2 ** 31) >>> 0,
    meta: modeDef.allowMeta ? metaBonuses(s) : NO_META,
    ...overrides,
  };
}
