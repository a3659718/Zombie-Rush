import {
  EVENT_CHANCE,
  EVENT_CHECK_INTERVAL,
  RANDOM_EVENTS,
  type RandomEventId,
} from '../../config/events.config';
import { ENEMY_BY_ID } from '../../config/enemies.config';
import { TAU } from '../core/math';
import type { World } from '../session/world';
import { spawnPickup } from './loot';
import { spawnEnemy } from './enemies';
import { spawnPoint } from './director';
import { spawnHazard } from './hazards';

/** EventManager: seeded random events with conditions, duration, weight, cooldown and cleanup. */
export function updateEvents(w: World, dt: number): void {
  if (w.cfg.benchmark || w.cfg.mode === 'bossRush') return;
  // tick active events
  for (let i = w.activeEvents.length - 1; i >= 0; i--) {
    const ev = w.activeEvents[i];
    ev.remaining -= dt;
    ev.tick -= dt;
    if (ev.id === 'meteorShower' && ev.tick <= 0) {
      ev.tick = 0.9;
      const p = w.player;
      const a = w.eventRng.next() * TAU;
      const r = w.eventRng.range(40, 300);
      spawnHazard(w, {
        kind: 'meteor',
        owner: 'neutral',
        x: p.x + Math.cos(a) * r,
        y: p.y + Math.sin(a) * r,
        r: 65,
        delay: 1.2,
        life: 0.4,
        damage: 16,
        source: 'meteorShower',
        once: true,
      });
    }
    if (ev.remaining <= 0) endEvent(w, i);
  }
  for (const k in w.eventCooldowns) {
    const id = k as RandomEventId;
    w.eventCooldowns[id] = (w.eventCooldowns[id] ?? 0) - dt;
  }
  w.eventCheckT -= dt;
  if (w.eventCheckT > 0) return;
  w.eventCheckT = EVENT_CHECK_INTERVAL;
  if (w.activeEvents.length > 0) return;
  if (w.eventRng.next() > EVENT_CHANCE) return;
  const timed = w.cfg.mode !== 'endless';
  const eligible = RANDOM_EVENTS.filter(
    (e) =>
      w.time >= e.minTime &&
      (!timed || w.time <= e.maxTime) &&
      (e.mapOnly === undefined || e.mapOnly === w.map.id) &&
      (w.eventCooldowns[e.id] ?? 0) <= 0 &&
      !(e.id === 'emergencyRecovery' && (w.cfg.mode === 'hardcore' || w.player.hp / w.player.maxHp > 0.6)),
  );
  const i = w.eventRng.weightedIndex(eligible.map((e) => e.weight));
  if (i >= 0) startEvent(w, eligible[i].id);
}

export function startEvent(w: World, id: RandomEventId): void {
  const def = RANDOM_EVENTS.find((e) => e.id === id);
  if (!def) return;
  const p = w.player;
  w.eventCooldowns[id] = def.cooldown;
  const near = () => {
    const a = w.eventRng.next() * TAU;
    return { x: p.x + Math.cos(a) * 160, y: p.y + Math.sin(a) * 160 };
  };
  switch (id) {
    case 'supplyDrop': {
      const pt = near();
      spawnPickup(w, 'supply', pt.x, pt.y, 1);
      break;
    }
    case 'goldRush':
      w.mods.gold = 3;
      break;
    case 'doubleXp':
      w.mods.xp = 2;
      break;
    case 'eliteInvasion':
      for (let k = 0; k < 3; k++) {
        const pt = spawnPoint(w);
        if (pt) spawnEnemy(w, ENEMY_BY_ID[k === 0 ? 'elite' : 'tank'], pt.x, pt.y, true);
      }
      break;
    case 'bloodMoon':
      w.mods.enemyHp = 1.3;
      w.mods.enemyDmg = 1.2;
      w.mods.xp = 1.5;
      w.mods.gold = 1.5;
      break;
    case 'meteorShower':
      break;
    case 'emergencyRecovery': {
      const pt = near();
      spawnPickup(w, 'heal', pt.x, pt.y, 50);
      break;
    }
    case 'weaponDiscovery':
      w.pendingDiscovery++;
      w.pendingLevelUps++;
      break;
    case 'mysteryChest': {
      const pt = near();
      spawnPickup(w, 'chest', pt.x, pt.y, 1);
      break;
    }
    case 'sandstorm':
      w.mods.playerSpeed = 0.85;
      break;
  }
  w.bus.emit('RANDOM_EVENT_STARTED', { id, duration: def.duration });
  if (def.duration > 0)
    w.activeEvents.push({ id, remaining: def.duration, duration: def.duration, tick: 0.5 });
  else w.bus.emit('RANDOM_EVENT_ENDED', { id });
}

function endEvent(w: World, index: number): void {
  const ev = w.activeEvents[index];
  w.activeEvents.splice(index, 1);
  // cleanup: restore modifiers touched by this event
  switch (ev.id) {
    case 'goldRush':
      w.mods.gold = 1;
      break;
    case 'doubleXp':
      w.mods.xp = 1;
      break;
    case 'bloodMoon':
      w.mods.enemyHp = 1;
      w.mods.enemyDmg = 1;
      w.mods.xp = 1;
      w.mods.gold = 1;
      break;
    case 'sandstorm':
      w.mods.playerSpeed = 1;
      break;
    default:
      break;
  }
  w.bus.emit('RANDOM_EVENT_ENDED', { id: ev.id });
}
