import type { BossDef } from '../types/game';

/**
 * Bosses are built from data-driven attack patterns. Every pattern is preceded by a
 * telegraph (visual + audio) of at least `telegraph` seconds.
 */
export const BOSSES: BossDef[] = [
  {
    id: 'mutantKing',
    hp: 2800,
    speed: 70,
    radius: 46,
    contactDamage: 22,
    color: '#9ef01a',
    accent: '#e63946',
    telegraph: 0.9,
    recovery: 1.1,
    phases: [
      {
        hpThreshold: 1,
        speedMult: 1,
        recoveryMult: 1,
        patterns: [
          { kind: 'fan', bullets: 7, arc: 1.0, speed: 230, damage: 14 },
          { kind: 'summon', enemy: 'walker', count: 8 },
          { kind: 'charge', speed: 520, damage: 26, distance: 420 },
        ],
      },
      {
        hpThreshold: 0.5,
        speedMult: 1.45,
        recoveryMult: 0.75,
        patterns: [
          { kind: 'fan', bullets: 11, arc: 1.3, speed: 260, damage: 16 },
          { kind: 'summon', enemy: 'runner', count: 10 },
          { kind: 'charge', speed: 620, damage: 30, distance: 520 },
          { kind: 'ring', bullets: 18, speed: 200, damage: 14, waves: 2 },
        ],
      },
    ],
  },
  {
    id: 'toxicTitan',
    hp: 3000,
    speed: 55,
    radius: 52,
    contactDamage: 20,
    color: '#70e000',
    accent: '#38b000',
    telegraph: 1.0,
    recovery: 1.2,
    phases: [
      {
        hpThreshold: 1,
        speedMult: 1,
        recoveryMult: 1,
        patterns: [
          { kind: 'zones', count: 4, radius: 70, damage: 12, linger: 5, zone: 'toxic' },
          { kind: 'fan', bullets: 5, arc: 0.6, speed: 200, damage: 14 },
        ],
      },
      {
        hpThreshold: 0.5,
        speedMult: 1.2,
        recoveryMult: 0.8,
        patterns: [
          { kind: 'zones', count: 7, radius: 80, damage: 14, linger: 6, zone: 'toxic' },
          { kind: 'ring', bullets: 16, speed: 170, damage: 14, waves: 3 },
          { kind: 'summon', enemy: 'toxicZombie', count: 6 },
        ],
      },
    ],
  },
  {
    id: 'mechAbomination',
    hp: 2900,
    speed: 60,
    radius: 48,
    contactDamage: 20,
    color: '#adb5bd',
    accent: '#e5383b',
    telegraph: 1.1,
    recovery: 1.1,
    phases: [
      {
        hpThreshold: 1,
        speedMult: 1,
        recoveryMult: 1,
        patterns: [
          { kind: 'laser', beams: 3, length: 700, damage: 24, rotate: 0 },
          { kind: 'summon', enemy: 'spitter', count: 4 },
          { kind: 'ring', bullets: 14, speed: 210, damage: 13, waves: 2 },
        ],
      },
      {
        hpThreshold: 0.5,
        speedMult: 1.25,
        recoveryMult: 0.75,
        patterns: [
          { kind: 'laser', beams: 5, length: 760, damage: 28, rotate: 0.5 },
          { kind: 'fan', bullets: 9, arc: 1.1, speed: 280, damage: 15 },
          { kind: 'summon', enemy: 'mutant', count: 2 },
        ],
      },
    ],
  },
  {
    id: 'frostGiant',
    hp: 3100,
    speed: 52,
    radius: 54,
    contactDamage: 24,
    color: '#caf0f8',
    accent: '#0077b6',
    telegraph: 1.0,
    recovery: 1.3,
    phases: [
      {
        hpThreshold: 1,
        speedMult: 1,
        recoveryMult: 1,
        patterns: [
          { kind: 'zones', count: 5, radius: 85, damage: 18, linger: 4, zone: 'ice' },
          { kind: 'ring', bullets: 12, speed: 180, damage: 14, waves: 2 },
        ],
      },
      {
        hpThreshold: 0.5,
        speedMult: 1.2,
        recoveryMult: 0.8,
        patterns: [
          { kind: 'zones', count: 8, radius: 95, damage: 20, linger: 5, zone: 'ice' },
          { kind: 'charge', speed: 480, damage: 30, distance: 420 },
          { kind: 'summon', enemy: 'iceZombie', count: 6 },
        ],
      },
    ],
  },
  {
    id: 'infernoBeast',
    hp: 2850,
    speed: 78,
    radius: 44,
    contactDamage: 22,
    color: '#ff5400',
    accent: '#ffbd00',
    telegraph: 0.9,
    recovery: 1.0,
    phases: [
      {
        hpThreshold: 1,
        speedMult: 1,
        recoveryMult: 1,
        patterns: [
          { kind: 'charge', speed: 600, damage: 28, distance: 460 },
          { kind: 'ring', bullets: 16, speed: 220, damage: 13, waves: 2 },
          { kind: 'zones', count: 4, radius: 70, damage: 14, linger: 3.5, zone: 'fire' },
        ],
      },
      {
        hpThreshold: 0.5,
        speedMult: 1.3,
        recoveryMult: 0.7,
        patterns: [
          { kind: 'charge', speed: 700, damage: 32, distance: 560 },
          { kind: 'ring', bullets: 24, speed: 240, damage: 14, waves: 3 },
          { kind: 'zones', count: 6, radius: 80, damage: 16, linger: 4, zone: 'fire' },
        ],
      },
    ],
  },
  {
    id: 'zombieCommander',
    hp: 3300,
    speed: 62,
    radius: 46,
    contactDamage: 20,
    color: '#5a189a',
    accent: '#ffd60a',
    telegraph: 1.0,
    recovery: 1.1,
    phases: [
      {
        hpThreshold: 1,
        speedMult: 1,
        recoveryMult: 1,
        patterns: [
          { kind: 'summon', enemy: 'shieldZombie', count: 5 },
          { kind: 'summon', enemy: 'spitter', count: 4 },
          { kind: 'fan', bullets: 7, arc: 0.9, speed: 240, damage: 14 },
        ],
      },
      {
        hpThreshold: 0.6,
        speedMult: 1.15,
        recoveryMult: 0.85,
        patterns: [
          { kind: 'summon', enemy: 'mutant', count: 3 },
          { kind: 'summon', enemy: 'exploder', count: 6 },
          { kind: 'ring', bullets: 18, speed: 210, damage: 14, waves: 2 },
        ],
      },
      {
        hpThreshold: 0.3,
        speedMult: 1.35,
        recoveryMult: 0.7,
        patterns: [
          { kind: 'summon', enemy: 'runner', count: 12 },
          { kind: 'laser', beams: 4, length: 700, damage: 26, rotate: 0.4 },
          { kind: 'fan', bullets: 13, arc: 1.4, speed: 270, damage: 15 },
        ],
      },
    ],
  },
];

export const BOSS_BY_ID: Record<string, BossDef> = Object.fromEntries(BOSSES.map((b) => [b.id, b]));
