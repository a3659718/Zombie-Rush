/** Random in-match events. All rolls use the session's seeded RNG. */
export type RandomEventId =
  | 'supplyDrop'
  | 'goldRush'
  | 'doubleXp'
  | 'eliteInvasion'
  | 'bloodMoon'
  | 'meteorShower'
  | 'emergencyRecovery'
  | 'weaponDiscovery'
  | 'mysteryChest'
  | 'sandstorm';

export interface RandomEventDef {
  id: RandomEventId;
  weight: number;
  duration: number;
  cooldown: number; // per-event cooldown
  minTime: number;
  maxTime: number; // do not start after this match time (keeps boss fight clean)
  icon: string;
  mapOnly?: string; // only on a given map
}

export const RANDOM_EVENTS: RandomEventDef[] = [
  { id: 'supplyDrop', weight: 3, duration: 0, cooldown: 30, minTime: 30, maxTime: 170, icon: '📦' },
  { id: 'goldRush', weight: 2, duration: 12, cooldown: 50, minTime: 25, maxTime: 145, icon: '🪙' },
  { id: 'doubleXp', weight: 2, duration: 12, cooldown: 50, minTime: 25, maxTime: 145, icon: '✨' },
  { id: 'eliteInvasion', weight: 1.2, duration: 0, cooldown: 60, minTime: 70, maxTime: 140, icon: '👑' },
  { id: 'bloodMoon', weight: 1, duration: 15, cooldown: 70, minTime: 60, maxTime: 135, icon: '🌕' },
  { id: 'meteorShower', weight: 1.4, duration: 10, cooldown: 50, minTime: 40, maxTime: 145, icon: '🌠' },
  { id: 'emergencyRecovery', weight: 1.5, duration: 0, cooldown: 60, minTime: 45, maxTime: 175, icon: '💖' },
  { id: 'weaponDiscovery', weight: 1, duration: 0, cooldown: 80, minTime: 35, maxTime: 140, icon: '🗡️' },
  { id: 'mysteryChest', weight: 1.4, duration: 0, cooldown: 45, minTime: 30, maxTime: 160, icon: '🎁' },
  {
    id: 'sandstorm',
    weight: 3,
    duration: 10,
    cooldown: 40,
    minTime: 30,
    maxTime: 145,
    icon: '🏜️',
    mapOnly: 'desert',
  },
];

export const EVENT_CHECK_INTERVAL = 9;
export const EVENT_CHANCE = 0.55;
