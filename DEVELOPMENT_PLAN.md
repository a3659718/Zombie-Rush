# Development Plan

Execution order used for v0.2.0, with status. ✅ = done and verified, ⚠️ = done with caveats, ⏳ = not done.

| #   | Step                                                                       | Status | Notes                                                                                     |
| --- | -------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| 1   | Project setup (Vite, React, TS, ESLint, Prettier, Vitest, Playwright)      | ✅     | strict TS, flat ESLint config                                                             |
| 2   | Core engine: fixed-step loop, RNG, EventBus, FSM, pools, spatial hash      | ✅     | unit-tested                                                                               |
| 3   | Player movement, keyboard + touch joystick                                 | ✅     | E2E on desktop and mobile emulation                                                       |
| 4   | Weapons and auto-attack (16 base)                                          | ✅     | 12 behaviour kinds                                                                        |
| 5   | Enemies and AI (12 + elite affixes)                                        | ✅     |                                                                                           |
| 6   | Horde Director (budget, stages, caps, hordes)                              | ✅     | unit-tested                                                                               |
| 7   | XP, gems, level-up queue, 3-choice upgrades, reroll / skip / banish        | ✅     | unit + E2E                                                                                |
| 8   | Passives (18) and stat caps                                                | ✅     |                                                                                           |
| 9   | Evolutions (12) + chests                                                   | ✅     | unit-tested                                                                               |
| 10  | Bosses (6) with phase FSM and telegraphs                                   | ✅     | unit-tested                                                                               |
| 11  | Maps (6), obstacles, hazards                                               | ✅     | every map × character smoke-tested                                                        |
| 12  | Random events (10)                                                         | ✅     |                                                                                           |
| 13  | Characters (8) with skills                                                 | ✅     |                                                                                           |
| 14  | HUD, menus, result screen, pause, settings                                 | ✅     |                                                                                           |
| 15  | Save system (versioned, validated, migration, corruption recovery)         | ✅     | unit-tested                                                                               |
| 16  | Progression: coins, account level, unlocks, meta upgrades, 14 achievements | ✅     |                                                                                           |
| 17  | Modes: Classic, Daily, Endless, Boss Rush, One Weapon, Hardcore            | ✅     | Classic most polished                                                                     |
| 18  | zh-TW / EN, PWA, CSP, audio, debug overlay, Benchmark Mode, Balance Lab    | ✅     | offline flow E2E-tested                                                                   |
| 19  | Tests and performance analysis                                             | ⚠️     | all pass; no real phone measured                                                          |
| 20  | Fix blocking bugs found in testing                                         | ✅     | see CHANGELOG (service worker reload, offline cache)                                      |
| 21  | Production build                                                           | ✅     | 138 KB gzip JS                                                                            |
| 22  | Documentation + CI/CD                                                      | ✅     |                                                                                           |
| 23  | Deploy                                                                     | ⏳     | GitHub Pages workflow ready; enable Pages in the repository settings (docs/DEPLOYMENT.md) |

## Definition of done for a release

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` all green.
- A full Classic match on desktop and on a real phone without errors.
- Performance numbers updated in docs/PERFORMANCE.md from real measurements.
- CHANGELOG entry and version bump in `package.json` (it drives the SW cache version).
