/** Generic finite state machine with an explicit transition table. */
export class StateMachine<S extends string> {
  private current: S;
  private listeners = new Set<(to: S, from: S) => void>();

  constructor(
    initial: S,
    private readonly transitions: Readonly<Record<S, readonly S[]>>,
  ) {
    this.current = initial;
  }

  get state(): S {
    return this.current;
  }

  can(to: S): boolean {
    return this.transitions[this.current]?.includes(to) ?? false;
  }

  /** Returns false (and stays put) for illegal transitions. */
  transition(to: S): boolean {
    if (to === this.current) return true;
    if (!this.can(to)) return false;
    const from = this.current;
    this.current = to;
    for (const l of this.listeners) l(to, from);
    return true;
  }

  force(to: S): void {
    const from = this.current;
    this.current = to;
    for (const l of this.listeners) l(to, from);
  }

  subscribe(fn: (to: S, from: S) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export type AppState =
  | 'BOOT'
  | 'ASSET_LOADING'
  | 'MAIN_MENU'
  | 'CHARACTER_SELECTION'
  | 'MATCH_SETUP'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'LEVEL_UP_SELECTION'
  | 'PAUSED'
  | 'BOSS_BATTLE'
  | 'MATCH_ENDED'
  | 'RESULT_SCREEN'
  | 'SETTINGS'
  | 'ERROR'
  | 'RECOVERY';

const MENUS: AppState[] = ['MAIN_MENU', 'CHARACTER_SELECTION', 'MATCH_SETUP', 'SETTINGS'];

export const APP_TRANSITIONS: Record<AppState, AppState[]> = {
  BOOT: ['ASSET_LOADING', 'ERROR'],
  ASSET_LOADING: ['MAIN_MENU', 'ERROR'],
  MAIN_MENU: [...MENUS, 'COUNTDOWN', 'ERROR'],
  CHARACTER_SELECTION: [...MENUS, 'ERROR'],
  MATCH_SETUP: [...MENUS, 'COUNTDOWN', 'ERROR'],
  SETTINGS: [...MENUS, 'ERROR'],
  COUNTDOWN: ['PLAYING', 'PAUSED', 'MAIN_MENU', 'ERROR'],
  PLAYING: ['LEVEL_UP_SELECTION', 'PAUSED', 'BOSS_BATTLE', 'MATCH_ENDED', 'ERROR'],
  BOSS_BATTLE: ['LEVEL_UP_SELECTION', 'PAUSED', 'PLAYING', 'MATCH_ENDED', 'ERROR'],
  LEVEL_UP_SELECTION: ['PLAYING', 'BOSS_BATTLE', 'PAUSED', 'MATCH_ENDED', 'ERROR'],
  PAUSED: ['PLAYING', 'BOSS_BATTLE', 'LEVEL_UP_SELECTION', 'COUNTDOWN', 'MAIN_MENU', 'MATCH_ENDED', 'ERROR'],
  MATCH_ENDED: ['RESULT_SCREEN', 'ERROR'],
  RESULT_SCREEN: ['COUNTDOWN', 'MAIN_MENU', ...MENUS, 'ERROR'],
  ERROR: ['RECOVERY', 'MAIN_MENU'],
  RECOVERY: ['MAIN_MENU', 'ERROR'],
};
