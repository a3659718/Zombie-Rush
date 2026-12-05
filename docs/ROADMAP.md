# Roadmap

Ordered by the project priorities: Playable > Fun > Replayable > Mobile > Performance > Visuals > Extensibility.

## Next (before a public launch)

1. **Real-device testing.** Run `/?bench` and full matches on at least one mid-range Android and
   one iPhone (Safari). Record the numbers in PERFORMANCE.md. Check the joystick feel, safe areas,
   audio unlock and PWA install on each.
2. **Human playtests** (5–10 people, 3 runs each). Use the local Statistics screen to compare pick
   rates with offer rates, death times and causes, and boss clear rates. Validate the bot findings:
   Gunslinger is strong, Pyromancer is weak, and Desert is the hardest map.
3. **Deploy:** turn on GitHub Pages (Settings → Pages → Source: GitHub Actions); see docs/DEPLOYMENT.md.
4. **Tutorial hints** for the first match (move → collect → level up), dismissible.

## Soon

- Evolutions for Shuriken, Plasma Orb, Electric Field and Auto Turret (4 more recipes).
- Hand-drawn sprite / icon set replacing emoji icons in the UI. Keep procedural fallbacks.
- Seeded replays: store seed + per-tick input, then rewatch or share a run. The simulation is already
  deterministic, so only input recording is needed.
- Gamepad support (Gamepad API → `PlayerInput`).
- Sprite-atlas batching or a WebGL renderer behind the `Renderer` interface, if phones need it.
- Code-split menus and the engine if the bundle grows beyond ~200 KB gzip.

## Later

- **Online leaderboard.** Needs a server that re-simulates submitted replays (seed + inputs), because
  local data is untrusted by design. No accounts are required for read-only boards.
- **Co-op multiplayer.** `src/networking/NetworkAdapter.ts` defines `PlayerInput`, `PlayerState`,
  `EnemyState`, `MatchState`, `GameSnapshot` and `GameEvent` plus a `LocalAdapter`. Lockstep fits the
  deterministic fixed-step simulation; an authoritative server with snapshot interpolation is the
  alternative for unreliable mobile networks. Not started.
- More languages (the i18n dictionaries are type-checked for completeness).
- Seasonal daily modifiers and community-voted maps.

## Not planned

- Paid APIs, ads, trackers, accounts or anything that needs a backend for single-player play.
