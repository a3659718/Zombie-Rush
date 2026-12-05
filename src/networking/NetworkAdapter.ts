/**
 * Multiplayer-ready seams. NOT a multiplayer implementation.
 *
 * Today the game is 100% single-player and offline: `LocalAdapter` simply loops the local
 * player's input back into the local simulation. The types below describe the data a future
 * authoritative server (or rollback/lockstep peer) would exchange, so that the simulation,
 * input and rendering layers already talk in these terms. See docs/ROADMAP.md.
 *
 * Design notes for the future:
 *  - GameSession is deterministic for a given seed + input stream (fixed 60 Hz step, seeded RNG
 *    streams), which is the prerequisite for lockstep or server reconciliation.
 *  - Local saves are untrusted; any online leaderboard must re-simulate or validate on a server.
 */
import type { PlayerInput as LocalInput } from '../game/input/PlayerInput';

export type PlayerId = string;

/** One player's input for one simulation tick. */
export interface PlayerInput extends LocalInput {
  playerId: PlayerId;
  tick: number;
}

export interface PlayerState {
  id: PlayerId;
  character: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  level: number;
  weapons: { id: string; level: number }[];
  dead: boolean;
}

export interface EnemyState {
  id: number;
  type: string;
  x: number;
  y: number;
  hp: number;
  elite: boolean;
  boss: boolean;
}

export interface MatchState {
  seed: number;
  mode: string;
  map: string;
  tick: number;
  time: number;
  phase: 'countdown' | 'playing' | 'levelup' | 'paused' | 'ended';
}

export interface GameSnapshot {
  match: MatchState;
  players: PlayerState[];
  enemies: EnemyState[];
}

export type GameEvent =
  | { type: 'PLAYER_JOINED'; playerId: PlayerId }
  | { type: 'PLAYER_LEFT'; playerId: PlayerId }
  | { type: 'UPGRADE_CHOSEN'; playerId: PlayerId; tick: number; optionId: string }
  | { type: 'MATCH_ENDED'; tick: number; outcome: 'victory' | 'survival' | 'defeat' };

export interface NetworkAdapter {
  readonly online: boolean;
  sendInput(input: PlayerInput): void;
  /** Inputs to apply for `tick` (all players). */
  inputsFor(tick: number): PlayerInput[];
  onSnapshot(fn: (s: GameSnapshot) => void): () => void;
  onEvent(fn: (e: GameEvent) => void): () => void;
  dispose(): void;
}

/** Single-player adapter: the only implementation that ships. No sockets, no servers. */
export class LocalAdapter implements NetworkAdapter {
  readonly online = false;
  private pending: PlayerInput[] = [];

  sendInput(input: PlayerInput): void {
    this.pending.push(input);
  }

  inputsFor(tick: number): PlayerInput[] {
    const out = this.pending.filter((i) => i.tick === tick);
    this.pending = this.pending.filter((i) => i.tick > tick);
    return out;
  }

  onSnapshot(): () => void {
    return () => undefined;
  }

  onEvent(): () => void {
    return () => undefined;
  }

  dispose(): void {
    this.pending = [];
  }
}
