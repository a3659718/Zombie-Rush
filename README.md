# Zombie Rush: 180 · 三分鐘殭屍生存戰

> **180 Seconds. Endless Zombies. One Survivor.**
> 180 秒。無盡殭屍。唯一倖存者。

**Play:** <https://a3659718.github.io/Zombie-Rush/> (once GitHub Pages is enabled; see [DEPLOYMENT.md](docs/DEPLOYMENT.md)) · 繁體中文 / English

An original, browser-based **survival action roguelite**. Each match lasts 180 seconds: move, let your
weapons fire automatically, collect XP gems, pick one of three upgrades per level, evolve weapons,
survive the horde and defeat the boss. Built for one-finger mobile play and keyboard desktop play,
works offline as a PWA, needs no account and no backend.

All art is procedural (Canvas2D shapes + emoji UI icons), all sounds are synthesised with Web Audio.
No third-party game assets are used.

---

## Features (implemented)

| Area        | What ships                                                                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core loop   | 180 s matches, 3 s countdown, auto-attack, XP gems, 3-choice level-ups with reroll / skip / banish, mini boss at 1:15, boss at 2:30, victory / survival / defeat results                                                        |
| Content     | 8 characters (each with an active skill), 16 base weapons, 16 evolutions, 18 passives, 12 enemy types + 4 elite affixes, 6 bosses (multi-phase FSM), 6 maps with hazards, 10 random events                                      |
| Modes       | Classic 180, Daily Challenge (date-seeded, banned weapons), Endless, Boss Rush, One Weapon, Hardcore                                                                                                                            |
| Progression | Coins, account level, permanent upgrades, character / map / mode unlocks, 14 achievements, personal bests, lifetime statistics, local-only analytics                                                                            |
| Controls    | WASD / arrows, Space = skill, Esc / P = pause, M = mute, 1-3 = pick upgrade, R = replay (result screen); floating or fixed touch joystick, on-screen skill and pause buttons                                                    |
| Platform    | Responsive portrait + landscape, safe-area aware, PWA (installable, offline), zh-TW + EN, reduced-motion / screen-shake / damage-number / quality settings                                                                      |
| Engineering | Fixed-step 60 Hz simulation, seeded RNG streams, Horde Director with spawn budget, spatial hash grid, object pools, typed EventBus, app FSM, adaptive quality, debug overlay, Benchmark Mode, Balance Lab + headless simulation |

## Quick start

Requires Node.js 22.13+ (developed on Node 26; CI uses Node 22).

```powershell
npm install
npm run dev        # http://localhost:5173
```

| Script                                                  | Purpose                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`                                           | Vite dev server                                                                      |
| `npm run build`                                         | Type-check + production build into `dist/` (adds CSP, generates `sw.js`)             |
| `npm run preview`                                       | Serve the production build on http://localhost:4173                                  |
| `npm run lint` / `npm run typecheck` / `npm run format` | ESLint, TypeScript, Prettier                                                         |
| `npm test`                                              | Vitest: unit + integration + headless performance + balance smoke                    |
| `npm run test:e2e`                                      | Playwright against the production build (desktop, mobile portrait, mobile landscape) |
| `npm run bench`                                         | Headless performance tests only (writes `perf-results/`)                             |
| `npm run sim`                                           | Balance smoke simulation (`CHARS=rookie,ninja MAPS=city,lab SEEDS=8 npm run sim`)    |

First-time E2E setup: `npx playwright install chromium`.

### Developer URLs

| URL                                 | What                                                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/?debug`                           | Debug overlay (FPS, sim/render ms, entity & pool counts, collision checks, spawn budget) and `window.__ZR_DEBUG__.engine` for tests |
| `/?bench` (or Settings → Benchmark) | Benchmark Mode: 100 / 300 / 500 / 1000 enemies, exports JSON / CSV, reports real measurements only                                  |
| `/?lab` (or Settings → Balance Lab) | Balance Lab: edit the balance config live, run headless simulations, import / export JSON                                           |

## Tests (results from this machine, 2026-12-05)

| Suite                                     | Result                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| ESLint, `tsc --noEmit`                    | clean                                                                            |
| Vitest (unit, integration, perf, balance) | 7 files, 66 tests passed                                                         |
| Playwright E2E (3 device profiles)        | 32 passed, 4 skipped (touch-only test on desktop; opt-in benchmark × 3 profiles) |

See [docs/PERFORMANCE.md](docs/PERFORMANCE.md) for the measured numbers and their caveats.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – layers, loop, state machines, diagrams
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) – rules and full content tables
- [docs/GAME_BALANCE.md](docs/GAME_BALANCE.md) – formulas, numbers, simulation results
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) – budgets, techniques, real measurements
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) – GitHub Pages (and alternative hosts)
- [docs/ROADMAP.md](docs/ROADMAP.md) – what is next
- [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), [CHANGELOG.md](CHANGELOG.md)

## Deviations from the original brief (deliberate)

- **Canvas2D instead of Phaser.** A purpose-built renderer (sprite caches, interpolation, culling,
  adaptive quality) keeps the bundle at ~140 KB gzipped and gives full control over the fixed-step
  simulation, which also runs headless in Node for tests and balance sims. See ARCHITECTURE.md.
- **Emoji icons in the UI** instead of drawn icon sets; game sprites are procedural.
- **Multiplayer is not implemented.** `src/networking/NetworkAdapter.ts` defines the data types and
  a `LocalAdapter`; the simulation is deterministic so lockstep / server authority can be added later.

## Privacy & security

No login, no server, no cookies, no analytics sent anywhere. Progress and the optional local
statistics live in `localStorage` on the device and can be exported / imported / reset in Settings.
Imported saves are size-limited, parsed safely and sanitised field by field. The production build
ships a strict Content-Security-Policy (`script-src 'self'`, no `eval`). Local data is never treated
as trusted leaderboard data.

## License

MIT – see [LICENSE](LICENSE).
