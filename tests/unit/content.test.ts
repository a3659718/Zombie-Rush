/**
 * Content integrity: every base weapon has exactly one valid evolution, and every piece of
 * content has names in both languages.
 */
import { describe, expect, it } from 'vitest';
import {
  BASE_WEAPONS,
  EVOLVED_WEAPONS,
  WEAPON_BY_ID,
  WEAPON_MAX_LEVEL,
} from '../../src/config/weapons.config';
import { EVOLUTIONS } from '../../src/config/evolutions.config';
import { PASSIVE_BY_ID } from '../../src/config/passives.config';
import { evolveWeapon } from '../../src/game/systems/evolution';
import { addWeapon, candidateOptions, recomputeStats } from '../../src/game/systems/upgrades';
import { makeT } from '../../src/i18n';
import { makeSession, run } from '../helpers/session';

describe('evolution recipes', () => {
  it('every base weapon has exactly one evolution with a valid passive and result', () => {
    expect(EVOLUTIONS.length).toBe(BASE_WEAPONS.length);
    for (const base of BASE_WEAPONS) {
      const r = EVOLUTIONS.filter((e) => e.weapon === base.id);
      expect(r.length, base.id).toBe(1);
      expect(PASSIVE_BY_ID[r[0].passive], r[0].passive).toBeTruthy();
      expect(WEAPON_BY_ID[r[0].result]?.evolved, r[0].result).toBe(true);
    }
  });
  it('every evolved weapon is the result of exactly one recipe', () => {
    for (const evo of EVOLVED_WEAPONS)
      expect(EVOLUTIONS.filter((e) => e.result === evo.id).length, evo.id).toBe(1);
  });
  it('no evolution needs HP Regeneration (it is never offered in Hardcore)', () => {
    expect(EVOLUTIONS.some((e) => e.passive === 'regen')).toBe(false);
  });
});

describe('new evolutions work in a match', () => {
  for (const [base, passive, result] of [
    ['shuriken', 'attackSpeed', 'shadowStorm'],
    ['plasmaOrb', 'maxHp', 'singularityCore'],
    ['electricField', 'magnet', 'teslaStorm'],
    ['autoTurret', 'might', 'fortressBattery'],
  ] as const) {
    it(`${base} + ${passive} -> ${result} evolves and deals damage`, () => {
      const s = makeSession({ seed: 3 });
      const w = s.world;
      w.player.weapons.length = 0;
      addWeapon(w, base, WEAPON_MAX_LEVEL);
      w.player.passives.push({ def: PASSIVE_BY_ID[passive], level: 1 });
      recomputeStats(w);
      const wi = w.player.weapons[0];
      expect(evolveWeapon(w, wi)).toBe(true);
      expect(wi.def.id).toBe(result);
      w.player.invulnT = 1e9;
      run(s, 40);
      expect(wi.damage).toBeGreaterThan(0);
    });
  }
  it('owning an evolved form removes its base weapon from the offers', () => {
    const s = makeSession();
    addWeapon(s.world, 'teslaStorm', WEAPON_MAX_LEVEL);
    const ids = candidateOptions(s.world, { banished: new Set() }).map((c) => c.opt.id);
    expect(ids).not.toContain('electricField');
  });
});

describe('translations', () => {
  it('every weapon has a name and description in English and Traditional Chinese', () => {
    for (const lang of ['en', 'zh-TW'] as const) {
      const t = makeT(lang);
      for (const w of [...BASE_WEAPONS, ...EVOLVED_WEAPONS]) {
        expect(t(`weapon.${w.id}.name`), `${lang} ${w.id}`).not.toBe(`weapon.${w.id}.name`);
        expect(t(`weapon.${w.id}.desc`), `${lang} ${w.id}`).not.toBe(`weapon.${w.id}.desc`);
      }
    }
  });
});
