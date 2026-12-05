# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/), versioning: SemVer.

## [0.2.0] – 2026-12-05

First complete playable version.

### Added

- 180-second survival roguelite loop: countdown, auto-attack, XP gems, three-choice level-ups with
  reroll / skip / banish, mini boss at 1:15, final boss at 2:30, victory / survival / defeat results.
- Content: 8 characters with skills, 16 weapons, 12 evolutions, 18 passives, 12 enemies, 4 elite
  affixes, 6 multi-phase bosses, 6 maps with hazards, 10 random events.
- Modes: Classic 180, Daily Challenge, Endless, Boss Rush, One Weapon, Hardcore.
- Progression: coins, account level, permanent upgrades, unlocks, 14 achievements, personal bests,
  history, local-only statistics.
- Mobile-first UI (portrait and landscape, floating or fixed joystick), keyboard controls, zh-TW and EN.
- PWA: installable, offline play, player-confirmed updates.
- Developer tools: debug overlay (`?debug`), Benchmark Mode (`?bench`), Balance Lab (`?lab`) with
  headless simulation.
- Tests: 66 Vitest tests (unit, integration, headless performance, balance smoke) and 32 Playwright
  E2E tests across 3 device profiles.
- Docs, GitHub Actions CI and a GitHub Pages deploy workflow (no secrets needed).

### Fixed (found during testing)

- The service worker's first install reloaded the page (`controllerchange`), which would have
  interrupted a player's first match. The page now reloads only after the player accepts an update.
- Offline play loaded a blank page: cached assets were missed because responses carry
  `Vary: Origin` and module scripts are requested with an `Origin` header. Cache lookups now ignore
  `Vary`, and redirected responses (Cloudflare `/index.html` → `/`) are re-wrapped before caching.
- Balance: XP curve, boss HP, enemy HP scaling and stage budgets retuned; Frost Aura and Energy
  Shield buffed (see docs/GAME_BALANCE.md).
