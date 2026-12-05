import { describe, expect, it } from 'vitest';
import { migrate, sanitizeSave } from '../../src/storage/validate';
import { defaultSave, SAVE_VERSION } from '../../src/storage/schema';
import { BACKUP_KEY, SAVE_KEY, SaveDataManager, type StorageLike } from '../../src/storage/SaveDataManager';
import {
  applyMatchResult,
  buyCharacter,
  buyMeta,
  isCharacterUnlocked,
  dailyConfig,
} from '../../src/progression/progression';
import { CHARACTER_BY_ID } from '../../src/config/characters.config';
import type { MatchResult } from '../../src/types/game';

class MemStorage implements StorageLike {
  m = new Map<string, string>();
  failWrites = false;
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.failWrites) throw new DOMException('quota', 'QuotaExceededError');
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

const result = (over: Partial<MatchResult> = {}): MatchResult => ({
  outcome: 'victory',
  perfect: false,
  mode: 'classic',
  character: 'rookie',
  map: 'city',
  difficulty: 'normal',
  seed: 1,
  time: 170,
  kills: 1200,
  bossKills: 2,
  eliteKills: 5,
  level: 18,
  totalDamage: 50000,
  damageByWeapon: [{ id: 'pistol', damage: 50000, kills: 1200, dps: 290 }],
  damageTaken: 100,
  minHpFraction: 0.4,
  endHpFraction: 0.6,
  evolutions: [],
  gold: 100,
  xpEarned: 900,
  weaponsUsed: ['pistol'],
  upgradesPicked: ['pistol'],
  ...over,
});

describe('save validation', () => {
  it('sanitizes garbage into a valid default save', () => {
    for (const bad of [
      null,
      42,
      'x',
      [],
      { coins: 'lots', selectedCharacter: '<img onerror=alert(1)>', settings: { volume: 99 } },
    ]) {
      const s = sanitizeSave(bad);
      expect(s.version).toBe(SAVE_VERSION);
      expect(s.selectedCharacter).toBe('rookie');
      expect(Number.isFinite(s.coins)).toBe(true);
    }
  });
  it('drops unknown achievements and clamps numbers', () => {
    const s = sanitizeSave({
      ...defaultSave(),
      coins: -50,
      achievements: { firstSurvivor: { at: 1 }, hacked: { at: 1 } },
    });
    expect(s.coins).toBe(0);
    expect(Object.keys(s.achievements)).toEqual(['firstSurvivor']);
  });
  it('migrates v1 (gold -> coins)', () => {
    const s = sanitizeSave(migrate({ version: 1, gold: 321 }));
    expect(s.coins).toBe(321);
    expect(s.version).toBe(2);
  });
  it('roundtrips through JSON', () => {
    const d = defaultSave('zh-TW');
    d.coins = 77;
    expect(sanitizeSave(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});

describe('SaveDataManager', () => {
  it('backs up corrupted JSON and starts fresh', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, '{not json');
    const m = new SaveDataManager(st);
    expect(m.recoveredFromCorruption).toBe(true);
    expect(st.getItem(BACKUP_KEY)).toBe('{not json');
    expect(m.data.coins).toBe(0);
  });
  it('persists and reloads', () => {
    const st = new MemStorage();
    const m = new SaveDataManager(st);
    m.update((d) => void (d.coins = 500), true);
    expect(new SaveDataManager(st).data.coins).toBe(500);
  });
  it('survives quota errors without throwing', () => {
    const st = new MemStorage();
    const m = new SaveDataManager(st);
    st.failWrites = true;
    expect(() => m.update((d) => void (d.coins = 1), true)).not.toThrow();
    expect(m.flush()).toBe(false);
  });
  it('rejects invalid imports', () => {
    const m = new SaveDataManager(new MemStorage());
    expect(m.importJson('nope')).toBe(false);
    expect(m.importJson(JSON.stringify({ coins: 5 }))).toBe(false); // no version: not a save
    expect(m.importJson(JSON.stringify({ version: 2, coins: 5 }))).toBe(true);
    expect(m.data.coins).toBe(5);
  });
});

describe('progression', () => {
  it('awards coins/xp and achievements exactly once', () => {
    const s = defaultSave();
    const r1 = applyMatchResult(s, result());
    expect(r1.coins).toBeGreaterThan(0);
    expect(r1.newAchievements).toContain('firstSurvivor');
    const r2 = applyMatchResult(s, result());
    expect(r2.newAchievements).not.toContain('firstSurvivor');
    expect(s.lifetime.matches).toBe(2);
    expect(s.lifetime.kills).toBe(2400);
  });
  it('personal best prefers better outcomes', () => {
    const s = defaultSave();
    applyMatchResult(s, result({ outcome: 'defeat', time: 100, deathCause: 'walker' }));
    expect(s.personalBest.classic?.outcome).toBe('defeat');
    applyMatchResult(s, result({ outcome: 'survival', time: 180 }));
    expect(s.personalBest.classic?.outcome).toBe('survival');
    applyMatchResult(s, result({ outcome: 'defeat', time: 179, deathCause: 'walker' }));
    expect(s.personalBest.classic?.outcome).toBe('survival');
  });
  it('characters cost coins; purchases cannot go negative', () => {
    const s = defaultSave();
    const coinChar = Object.values(CHARACTER_BY_ID).find((c) => c.unlock.type === 'coins')!;
    expect(buyCharacter(s, coinChar.id)).toBe(false);
    s.coins = coinChar.unlock.value!;
    expect(buyCharacter(s, coinChar.id)).toBe(true);
    expect(s.coins).toBe(0);
    expect(isCharacterUnlocked(s, coinChar)).toBe(true);
    expect(buyMeta(s, 'maxHp')).toBe(false);
  });
  it('daily config is deterministic per day', () => {
    expect(dailyConfig('2026-12-05')).toEqual(dailyConfig('2026-12-05'));
    expect(dailyConfig('2026-12-05').seed).not.toBe(dailyConfig('2026-12-06').seed);
  });
});
