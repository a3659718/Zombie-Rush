import type { MatchResult } from '../../types/game';

/** Typed game events. High-frequency events (kills, xp) are batched once per tick. */
export interface GameEvents {
  GAME_STARTED: { seed: number; mode: string };
  GAME_PAUSED: { reason: string };
  GAME_RESUMED: Record<string, never>;
  GAME_ENDED: { result: MatchResult };
  PLAYER_MOVED: { x: number; y: number };
  PLAYER_DAMAGED: { amount: number; hp: number; source: string };
  PLAYER_HEALED: { amount: number; hp: number };
  PLAYER_DIED: { cause: string };
  ENEMY_SPAWNED: { count: number };
  ENEMY_KILLED: { count: number; elites: number };
  BOSS_WARNING: { id: string; mini: boolean };
  BOSS_SPAWNED: { id: string; mini: boolean };
  BOSS_PHASE_CHANGED: { id: string; phase: number };
  BOSS_DEFEATED: { id: string; mini: boolean };
  BOSS_TELEGRAPH: { id: string; pattern: string };
  WEAPON_FIRED: { counts: Record<string, number> };
  WEAPON_UPGRADED: { id: string; level: number };
  WEAPON_ACQUIRED: { id: string };
  WEAPON_EVOLVED: { from: string; to: string };
  XP_COLLECTED: { amount: number };
  PLAYER_LEVEL_UP: { level: number };
  UPGRADE_SELECTED: { type: string; id: string };
  LOOT_DROPPED: { kind: string };
  LOOT_COLLECTED: { kind: string; value: number };
  RANDOM_EVENT_STARTED: { id: string; duration: number };
  RANDOM_EVENT_ENDED: { id: string };
  ACHIEVEMENT_UNLOCKED: { id: string };
  SCORE_UPDATED: { kills: number; gold: number };
  SKILL_USED: { kind: string };
  HAZARD_WARNING: { kind: string };
}

export type GameEventName = keyof GameEvents;
type Handler<K extends GameEventName> = (payload: GameEvents[K]) => void;

export class EventBus {
  private handlers = new Map<GameEventName, Set<Handler<GameEventName>>>();

  on<K extends GameEventName>(name: K, fn: Handler<K>): () => void {
    let set = this.handlers.get(name);
    if (!set) {
      set = new Set();
      this.handlers.set(name, set);
    }
    set.add(fn as Handler<GameEventName>);
    return () => this.off(name, fn);
  }

  off<K extends GameEventName>(name: K, fn: Handler<K>): void {
    this.handlers.get(name)?.delete(fn as Handler<GameEventName>);
  }

  emit<K extends GameEventName>(name: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(name);
    if (!set) return;
    for (const fn of set) (fn as Handler<K>)(payload);
  }

  has(name: GameEventName): boolean {
    return (this.handlers.get(name)?.size ?? 0) > 0;
  }

  listenerCount(): number {
    let n = 0;
    for (const s of this.handlers.values()) n += s.size;
    return n;
  }

  clear(): void {
    this.handlers.clear();
  }
}
