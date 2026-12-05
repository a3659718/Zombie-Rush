# Architecture

Zombie Rush: 180 is a static single-page app: React 19 for menus and HUD, a custom Canvas2D
renderer for the game world, and a renderer-agnostic simulation that also runs in Node.

## Layers

```mermaid
flowchart TB
  subgraph UI["React UI (src/app, src/components)"]
    App[App + appMachine] --> Menus[Menus / Collection / Settings]
    App --> GameScreen
    GameScreen --> Hud & LevelUpModal & PauseMenu & ResultScreen
  end
  subgraph Engine["Engine (src/game/GameEngine.ts)"]
    Loop[rAF loop + fixed-step accumulator]
    Input[InputManager<br/>keyboard / joystick]
    Renderer[Renderer + EffectManager<br/>Canvas2D]
    Audio[AudioManager<br/>Web Audio synth]
    Perf[PerformanceMonitor<br/>adaptive quality]
  end
  subgraph Sim["Simulation (src/game/session, src/game/systems) - no DOM"]
    Session[GameSession] --> World[(World)]
    Systems[player · director · boss · enemies · weapons<br/>projectiles · hazards · loot · events · upgrades]
    Session --> Systems --> World
  end
  subgraph Data["Data (src/config, src/storage, src/progression)"]
    Config[Content + balance config]
    Save[SaveDataManager<br/>localStorage v2]
    Prog[progression.ts]
  end
  GameScreen --> Engine
  Loop --> Session
  Input --> Loop
  World --> Renderer
  Session -- EventBus --> Audio & GameScreen
  Config --> Sim
  GameScreen --> Prog --> Save
```

The simulation never touches the DOM, `window` or time sources. That property is what makes
headless tests, the Balance Lab and deterministic replays possible.

## The game loop

```mermaid
sequenceDiagram
  participant RAF as requestAnimationFrame
  participant E as GameEngine
  participant S as GameSession
  participant R as Renderer
  RAF->>E: frame(now)
  E->>E: acc += min(now - last, 250ms) × timeScale
  loop while acc ≥ 1/60 (max 5 steps)
    E->>S: step(input)
    S->>S: rebuild spatial hash, run systems in fixed order
    S-->>E: batched events (kills, xp, level-up, boss...)
  end
  E->>R: render(world, alpha = acc / dt)
  E->>E: HUD snapshot @10 Hz, debug stats @4 Hz
```

- **Fixed step** of 1/60 s; at most 5 catch-up steps per frame (prevents the spiral of death).
  Positions are interpolated (`px/py` → `x/y`) so rendering is smooth at any refresh rate.
- **System order per step**: player → director → boss queue → enemies → bosses → weapons →
  projectiles → hazards → pickups → events → end check → level-up check.
- **Visibility**: the match auto-pauses when the tab is hidden; on window blur held keys and the joystick are released.
- **React** receives a HUD snapshot at 10 Hz (not per frame) to avoid re-render storms.

## Determinism and RNG

`Rng` is mulberry32. A match seed forks independent streams: combat (`rng`), spawning
(`spawnRng`), upgrade offers (`upgradeRng`) and events (`eventRng`). Picking a different upgrade
therefore does not change which zombies spawn. The same seed + the same inputs give the same match
(covered by integration tests). The Daily Challenge seed is a hash of the date.

## Entities, pools and the spatial hash

- Enemies, projectiles, enemy projectiles, pickups and hazards live in fixed-capacity `Pool`s
  that are allocated once. `acquire()` returns `null` when exhausted, so callers degrade instead of
  allocating. Releases are idempotent (double-release guard), and the death path has its own guard,
  so an enemy can only die once.
- `SpatialHashGrid` (64 px cells, 4096 buckets, typed arrays, linked lists) is rebuilt every
  step in O(n). Weapons and contact checks query it; hash collisions are filtered per cell.
  Bosses are kept out of the grid and tested separately (they are huge and few).
- Per-enemy `hitT` typed arrays implement hit intervals for auras, orbits and tornadoes without maps.
- Visual effects go through a 4096-entry ring buffer (`emitFx`), so the simulation never allocates
  for effects. The renderer drains it.
- Gem count is capped (`maxGems`); overflow merges into existing gems so XP is never lost.

## Horde Director

Every step the director adds `budgetPerSec × difficulty × mods` to a spawn budget (capped) and
_buys_ enemies from the current stage's weighted table (with per-map bias) while budget and the
active cap allow. Each enemy has a `cost`. From stage 4, hordes come from a rotating direction.
Spawn points sit on a ring outside the visible area and are rejected if they land inside an obstacle.
The director also schedules the mini boss (75 s) and boss (150 s) with a 2.5 s warning, Endless /
Boss Rush bosses, and map hazards (lab lasers, ice, fire, meteors).

## State machines

App level (`src/game/core/StateMachine.ts`, `APP_TRANSITIONS`):

```mermaid
stateDiagram-v2
  [*] --> BOOT --> ASSET_LOADING --> MAIN_MENU
  MAIN_MENU --> CHARACTER_SELECTION
  MAIN_MENU --> MATCH_SETUP
  MAIN_MENU --> SETTINGS
  MAIN_MENU --> COUNTDOWN
  MATCH_SETUP --> COUNTDOWN
  COUNTDOWN --> PLAYING
  PLAYING --> LEVEL_UP_SELECTION --> PLAYING
  PLAYING --> BOSS_BATTLE --> MATCH_ENDED
  PLAYING --> PAUSED --> PLAYING
  PAUSED --> MAIN_MENU
  PLAYING --> MATCH_ENDED --> RESULT_SCREEN
  RESULT_SCREEN --> COUNTDOWN
  RESULT_SCREEN --> MAIN_MENU
  ERROR --> RECOVERY --> MAIN_MENU
```

Illegal transitions are rejected (unit-tested). Every state can reach `ERROR`; an `ErrorBoundary`
offers recovery to the menu.

Boss level (`src/game/systems/boss.ts`):

```mermaid
stateDiagram-v2
  [*] --> intro
  intro --> chase
  chase --> telegraph: pattern timer
  telegraph --> attack: warning shown (cone / line / circles)
  attack --> recovery
  recovery --> chase
  chase --> transition: HP below phase threshold
  telegraph --> transition
  transition --> chase: invulnerable 1.4 s
  chase --> defeated: HP ≤ 0
```

Patterns: `fan`, `ring`, `summon`, `charge`, `zones`, `laser`. Every damaging pattern is telegraphed
first. Damage-over-time cannot finish a boss; a real hit must land.

## Events

`EventBus` is a typed map (`GameEvents`) with on/off/emit. High-frequency events (kills, XP, weapon
fire) are batched once per step instead of being emitted per entity. The GameScreen and AudioManager
subscribe; the session clears all listeners on `dispose()` (tested).

## Persistence

`SaveDataManager` keeps one versioned JSON document (`zr180.save`, version 2):

- `migrate()` upgrades old versions step by step (v1 `gold` → `coins`).
- `sanitizeSave()` validates every field of untrusted data (types, ranges, known ids only), drops
  unknown keys and never throws.
- Corrupted JSON is copied to `zr180.save.corrupt` and the game starts fresh.
- Writes are debounced (300 ms) and flushed immediately after a match. Quota or private-mode
  errors are caught, and the game keeps running in memory.
- Export / import in Settings. Imports are size-limited and must look like a save.

## PWA

`vite.config.ts` generates `dist/sw.js` from `src/sw-template.js` with a versioned cache and the
exact list of built files. Navigations are network-first with an offline fallback to the cached
shell; hashed assets are cache-first. Cache lookups use `ignoreVary` (assets are served with
`Vary: Origin`), and redirected responses are re-wrapped (Cloudflare redirects `/index.html`).
A new worker waits; the player sees an update banner and decides when to reload. The page only
reloads after an accepted update, never on first install, so a running match is not interrupted.

## Security

- CSP meta injected into production `index.html`: `default-src 'self'; script-src 'self'`, no `eval`,
  `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- `public/_headers` sets `nosniff`, a referrer policy, a permissions policy and cache rules on hosts that support it (e.g. Cloudflare Pages; GitHub Pages ignores it).
- No `dangerouslySetInnerHTML`; all text goes through React. Imported data is sanitised.

## Directory map

```
src/
  app/            App shell, store (React context over SaveDataManager), view routing
  components/     Screens, HUD, modals, Benchmark, BalanceLab, DebugOverlay
  config/         All content + balance as typed data (weapons, enemies, bosses, maps, ...)
  game/
    core/         Rng, math, EventBus, StateMachine, PerformanceMonitor
    session/      World types + GameSession (one match)
    systems/      Pure functions over World
    spatial/      SpatialHashGrid
    pooling/      Pool
    input/        PlayerInput, InputManager
    rendering/    Renderer, sprite cache, EffectManager
    audio/        AudioManager (procedural SFX + music)
    sim/          AutoPlayer bot + headless simulateMatch
    GameEngine.ts Browser glue: loop, renderer, input, audio, HUD snapshots
  i18n/           en + zh-TW dictionaries (same shape, type-checked)
  networking/     NetworkAdapter types + LocalAdapter (no multiplayer yet)
  progression/    Rewards, unlocks, achievements, daily config
  storage/        Save schema, validation, migration, manager
tests/            unit, integration, performance (Vitest) and e2e (Playwright)
```

## Why not Phaser?

The brief suggested Phaser. A focused Canvas2D renderer was chosen because:

1. The simulation must run headless (tests, balance sims at ~100× real time), which is simplest
   when the engine owns the loop and nothing depends on a game framework's scene graph.
2. Bundle size: the whole app is ~140 KB gzipped, which matters on mobile networks.
3. Hot paths (spatial hash, pools, typed arrays, sprite caches) are explicit and measurable.

The cost is that we maintain our own renderer and have no physics or animation tooling.
