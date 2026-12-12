# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/), versioning: SemVer.

## [0.3.0] – 2026-12-12

### Added

- 4 new evolutions, so every base weapon now evolves (16 in total):
  - Shadow Storm (Shuriken + Rapid Fire)
  - Singularity Core (Plasma Orb + Maximum HP)
  - Tesla Storm (Electric Field + Pickup Radius)
  - Fortress Battery (Auto Turret + Attack Power); evolved turrets fire twice as fast
- Content-integrity tests: every weapon has one valid evolution and names in both languages.

### Changed

- Gunslinger damage multiplier 1.15 → 1.08.
- Pyromancer HP 95 → 115, armor +1, fire bonus +35 %, Flame Burst cooldown 12 s.
- Ninja HP 85 → 95.
- See docs/GAME_BALANCE.md for the simulation data behind these numbers.

## [0.2.1] – 2026-12-10

Fixes from a full code review. Each gameplay fix has a regression test that fails on 0.2.0.

### Changed

- Main menu top bar stays on one line on narrow phones (320–480 px), even with large coin counts.
- Benchmark and Balance Lab load on demand, so players no longer download them (main chunk
  141.0 → 138.8 KB gzip; both chunks are still precached for offline use).
- GitHub Actions upgraded to their Node 24 releases (checkout v7, setup-node v7,
  configure-pages v6, upload-pages-artifact v5, deploy-pages v5, upload-artifact v7).

### Fixed

- Mobile: level-up, pause and result dialogs can be scrolled by touch again. Before, content
  below the fold (reroll / skip / banish, Quit, result stats) was unreachable on small or
  landscape phones.
- Auto quality no longer drops to blurry "low" on 30 fps-capped devices (iOS Low Power Mode,
  battery savers). It now uses the real work per frame, and can raise quality again.
- iOS: sound comes back after a phone call or app switch when the player resumes the game.
- Ninja Blink travels straight when facing exactly up or down (it went diagonally, ~41 % too far).
- Hardcore really has no healing: supply drops and the Rookie's Adrenaline no longer heal there.
- Gold Rush / Blood Moon multiplied gold twice (×9 instead of ×3).
- Death causes show readable names (lab laser, map hazards, meteor shower, gave up) in both languages.
- Endless: in long runs the pickup pool filled up and new XP gems and evolution chests silently
  vanished. Old uncollected coins / heals / magnets are now recycled instead.
- Boss sweeping lasers (Mechanical Abomination phase 2, Zombie Commander phase 3) now rotate as
  designed: three telegraphed volleys.
- Burn damage on bosses counts in the result screen's damage and DPS.
- Banish during a Weapon Discovery level-up replaces the card with another new weapon.
- Settings and purchases are saved when the app goes to the background (iOS may kill it without
  `pagehide`).
- Two open tabs: the second tab's "update" button reloads instead of doing nothing.
- Keyboard: Space / Enter activate the focused button; the skill button works with the keyboard.
- Local statistics: upgrade "offered" counts no longer double when pausing during a level-up.
- Developer tools: Balance Lab files can no longer skip the final boss or crash Endless;
  Benchmark timers are cleared when leaving the screen.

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
