import { DEFAULT_BALANCE, type Balance } from '../../config/balance.config';
import { NO_META } from '../../config/game.config';
import type { DifficultyId, GameModeId, MatchConfig, MatchResult } from '../../types/game';
import { GameSession } from '../session/GameSession';
import { AutoPlayer } from './AutoPlayer';
import { addWeapon } from '../systems/upgrades';

export interface SimOptions {
  character?: string;
  map?: string;
  mode?: GameModeId;
  difficulty?: DifficultyId;
  seed?: number;
  balance?: Balance;
  skill?: number;
  maxTime?: number;
  preferWeapon?: string;
}

/** Runs a full match headlessly with the AutoPlayer. Deterministic for a given seed. */
export function simulateMatch(o: SimOptions = {}): MatchResult & { levelTimes: number[] } {
  const cfg: MatchConfig = {
    mode: o.mode ?? 'classic',
    character: o.character ?? 'rookie',
    map: o.map ?? 'city',
    difficulty: o.difficulty ?? 'normal',
    seed: o.seed ?? 1,
    meta: NO_META,
  };
  const s = new GameSession(cfg, o.balance ?? DEFAULT_BALANCE, { countdown: 0 });
  const ai = new AutoPlayer(o.skill ?? 0.8, o.preferWeapon);
  const levelTimes: number[] = [];
  s.bus.on('PLAYER_LEVEL_UP', () => levelTimes.push(Math.round(s.time)));
  const maxSteps = Math.ceil((o.maxTime ?? 600) / s.world.fixedDt);
  for (let i = 0; i < maxSteps && s.phase !== 'ended'; i++) {
    if (s.phase === 'levelup' && s.levelUpOptions) {
      s.chooseUpgrade(ai.choose(s.levelUpOptions, s));
      continue;
    }
    s.step(ai.decide(s));
  }
  if (s.phase !== 'ended') s.end('survival');
  const r = s.result!;
  s.dispose();
  return { ...r, levelTimes };
}

/**
 * Weapon DPS against a stationary crowd of dummies (benchmark mode keeps them alive and
 * the player is invulnerable). Measures single-weapon damage over `seconds`.
 */
export function weaponDps(
  weaponId: string,
  level: number,
  seconds = 20,
  balance: Balance = DEFAULT_BALANCE,
): number {
  const cfg: MatchConfig = {
    mode: 'classic',
    character: 'rookie',
    map: 'city',
    difficulty: 'normal',
    seed: 7,
    meta: NO_META,
    benchmark: { enemies: 60, projectiles: 0 },
  };
  const s = new GameSession(cfg, balance, { countdown: 0 });
  const w = s.world;
  w.player.weapons.length = 0;
  addWeapon(w, weaponId, level);
  const input = { moveX: 0, moveY: 0, skill: false };
  const steps = Math.round(seconds / w.fixedDt);
  for (let i = 0; i < steps; i++) {
    // freeze dummies in place so every weapon sees the same target layout
    for (const e of w.enemies.items) if (e.active) e.speed = 0;
    s.step(input);
  }
  const dmg = w.player.weapons[0]?.damage ?? 0;
  s.dispose();
  return dmg / seconds;
}
