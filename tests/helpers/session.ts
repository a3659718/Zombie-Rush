import { NO_META } from '../../src/config/game.config';
import { GameSession } from '../../src/game/session/GameSession';
import { NO_INPUT } from '../../src/game/input/PlayerInput';
import type { MatchConfig } from '../../src/types/game';

export function makeSession(over: Partial<MatchConfig> = {}): GameSession {
  return new GameSession(
    {
      mode: 'classic',
      character: 'rookie',
      map: 'city',
      difficulty: 'normal',
      seed: 1,
      meta: NO_META,
      ...over,
    },
    undefined,
    { countdown: 0 },
  );
}

/** Steps the session; resolves level-ups by picking option 0. */
export function run(s: GameSession, seconds: number): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps && s.phase !== 'ended'; i++) {
    if (s.phase === 'levelup') s.chooseUpgrade(0);
    s.step(NO_INPUT);
  }
}

/** Removes every enemy so a test can place its own. */
export function clearEnemies(s: GameSession): void {
  s.world.enemies.releaseAll();
  s.world.bosses.length = 0;
}
