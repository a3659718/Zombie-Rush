# Game Design

**Pitch:** 180 seconds, endless zombies, one survivor. A short, readable, mobile-first survival
roguelite. Easy to start, hard to master, and one more run always fits.

Design priorities, in order: Playable → Fun → Replayable → Mobile → Performance → Visuals → Extensibility.

## Match flow (Classic 180)

| Time      | Stage       | What happens                                                                             |
| --------- | ----------- | ---------------------------------------------------------------------------------------- |
| 0:00      | countdown   | 3 s, invulnerable                                                                        |
| 0:00–0:30 | 1 · warm-up | walkers only, learn to move                                                              |
| 0:30–1:00 | 2           | runners and crawlers                                                                     |
| 1:00–1:30 | 3           | tanks, spitters, shield zombies, first elites                                            |
| 1:15      | mini boss   | the map's mini boss (phase 1 only, 32 % HP), drops an evolution chest                    |
| 1:30–2:00 | 4 · horde   | directional hordes, exploders, toxic and ice zombies                                     |
| 2:00–2:30 | 5 · peak    | summoners and mutants, highest spawn budget                                              |
| 2:30      | **boss**    | warning, then the map's final boss (2–3 phases); spawning slows so the fight is readable |
| 3:00      | end         | alive = **Survival**; boss defeated at any time = **Victory**; HP 0 = **Defeat**         |

Victory pays more than survival. A perfect victory (no damage taken) has its own achievement.

## Controls

- **Mobile:** drag anywhere to move (floating joystick, or fixed in Settings); on-screen skill and
  pause buttons; level-up cards need a deliberate tap (350 ms guard against accidental taps).
- **Desktop:** WASD / arrows, Space = skill, Esc / P = pause, M = mute, 1–3 = choose an upgrade,
  R = play again on the result screen.
- Weapons always fire automatically at the nearest or best target.

## Level-ups

XP gems drop from every kill and are pulled in by the pickup radius. Each level offers 3 distinct
weighted options: a new weapon (6 slots), weapon upgrade (max Lv 5), new passive (6 slots), passive
upgrade, or fallbacks (heal 30 % / +25 gold) when everything is maxed. Several levels from one
pickup are queued. Per match: 2 rerolls (+ meta upgrade), 2 skips (+5 gold), 1 banish
(removes a new weapon or passive from the pool for that run). Passives needed by an owned weapon's
evolution are offered more often, and the card says so.

## Evolution

Weapon at Lv 5 + the listed passive owned → the next **evolution chest** (dropped by elites, the
mini boss, bosses and the Mystery Chest event) evolves it. The evolved weapon replaces the base one
in the same slot. Its stats reset, and the result screen still credits the base form's damage.

| Base weapon    | + Passive          | → Evolution        |
| -------------- | ------------------ | ------------------ |
| Pistol         | Rapid Fire         | Gatling Storm      |
| Shotgun        | Ammo Expansion     | Thunder Cannon     |
| Boomerang      | Projectile Speed   | Cyclone Blades     |
| Lightning      | Energy Core        | Chain Thunderstorm |
| Fireball       | Area Expansion     | Inferno Vortex     |
| Frost Aura     | Cooldown Reduction | Absolute Zero      |
| Combat Drone   | Mechanical Core    | Drone Legion       |
| Energy Shield  | Defense Armor      | Reflective Barrier |
| Laser Beam     | Energy Core        | Solar Beam         |
| Meteor         | Critical Power     | Apocalypse Rain    |
| Spin Blade     | Rapid Fire         | Infinite Blades    |
| Tornado        | Duration           | Hurricane          |
| Shuriken       | Rapid Fire         | Shadow Storm       |
| Plasma Orb     | Maximum HP         | Singularity Core   |
| Electric Field | Pickup Radius      | Tesla Storm        |
| Auto Turret    | Attack Power       | Fortress Battery   |

Every base weapon has exactly one evolution (16 in total). Evolution passives were chosen so the
upgrade bias they create does not pull fragile characters away from survival picks (see GAME_BALANCE).

## Weapons (16 base)

| Weapon         | 中文       | Behaviour                     | Rarity   | Base dmg    | Cooldown (s)      |
| -------------- | ---------- | ----------------------------- | -------- | ----------- | ----------------- |
| Pistol         | 手槍       | aimed projectile              | common   | 10          | 0.70              |
| Shotgun        | 霰彈槍     | spread cone                   | common   | 8 × pellets | 1.25              |
| Boomerang      | 迴力鏢     | returns, pierces              | uncommon | 14          | 1.60              |
| Shuriken       | 手裏劍     | fast piercing projectile      | common   | 9           | 0.85              |
| Spin Blade     | 旋轉刀刃   | orbits the player             | uncommon | 9           | 0.50 hit interval |
| Lightning      | 閃電       | strikes and chains            | uncommon | 18          | 1.40              |
| Plasma Orb     | 電漿球     | slow orb that explodes        | rare     | 12          | 2.20              |
| Laser Beam     | 雷射光束   | piercing beam                 | rare     | 17          | 1.70              |
| Electric Field | 電場       | damage aura                   | uncommon | 11          | 1.10              |
| Fireball       | 火球       | explodes + burn               | common   | 15          | 1.45              |
| Frost Aura     | 冰霜光環   | slow aura, freeze chance      | common   | 7           | 0.45              |
| Meteor         | 隕石       | telegraphed area strikes      | rare     | 34          | 2.60              |
| Tornado        | 龍捲風     | wandering area, pulls         | uncommon | 7           | 3.20              |
| Combat Drone   | 戰鬥無人機 | drones shoot nearby enemies   | uncommon | 8           | 0.75              |
| Auto Turret    | 自動砲塔   | places turrets                | rare     | 9           | 5.50              |
| Energy Shield  | 能量護盾   | pulse that pushes and damages | uncommon | 15          | 1.15              |

## Passives (18)

Attack Power, Rapid Fire, Cooldown Reduction, Critical Chance, Critical Power, Movement Speed,
Maximum HP, HP Regeneration, Defense Armor, Area Expansion, Projectile Speed, Ammo Expansion (max 2),
Pickup Radius, Experience Boost, Luck, Duration, Energy Core, Mechanical Core.
Global caps (`STAT_CAPS`) keep crit, cooldown, armor and projectile counts sane.

## Characters (8)

| Character       | 中文       | HP  | Speed | Start weapon  | Skill (cooldown)                               | Unlock         |
| --------------- | ---------- | --- | ----- | ------------- | ---------------------------------------------- | -------------- |
| Rookie Survivor | 新手倖存者 | 130 | 200   | Pistol        | Adrenaline: heal 30 % + speed (30 s)           | default        |
| Gunslinger      | 神槍手     | 95  | 205   | Pistol (Lv 2) | Bullet Storm: 24-shot ring (14 s)              | 300 coins      |
| Engineer        | 工程師     | 110 | 190   | Combat Drone  | Defense Bot (18 s)                             | 500 coins      |
| Scientist       | 科學家     | 100 | 195   | Plasma Orb    | Energy Pulse: knockback, clears bullets (12 s) | First Survivor |
| Ninja           | 忍者       | 95  | 240   | Shuriken      | Blink with brief invulnerability (6 s)         | 700 coins      |
| Pyromancer      | 火焰術士   | 115 | 195   | Fireball      | Flame Burst (12 s)                             | account Lv 3   |
| Guardian        | 守護者     | 170 | 175   | Energy Shield | Aegis: 3 s invulnerable (25 s)                 | 900 coins      |
| Frost Mage      | 冰霜法師   | 100 | 190   | Frost Aura    | Frost Shock: freeze area (16 s)                | Metamorphosis  |

## Enemies (12) and elites

| Enemy         | HP  | Speed | Contact dmg | Behaviour                        | Budget cost |
| ------------- | --- | ----- | ----------- | -------------------------------- | ----------- |
| Walker        | 12  | 68    | 8           | chase                            | 1           |
| Runner        | 9   | 140   | 6           | chase                            | 1.4         |
| Crawler       | 7   | 118   | 5           | chase (small)                    | 0.9         |
| Tank          | 90  | 52    | 16          | chase, knockback resistant       | 4.5         |
| Spitter       | 20  | 64    | 9           | keeps distance, telegraphed spit | 2.5         |
| Exploder      | 18  | 92    | 22          | flashes, then explodes           | 2           |
| Shield Zombie | 40  | 62    | 10          | frontal damage reduction         | 3           |
| Ice Zombie    | 28  | 66    | 8           | leaves slowing ice               | 2.5         |
| Toxic Zombie  | 26  | 72    | 8           | leaves poison puddles            | 2.5         |
| Summoner      | 55  | 48    | 8           | summons walkers                  | 5           |
| Mutant        | 60  | 82    | 18          | telegraphed charge               | 4.5         |
| Elite Zombie  | 120 | 75    | 14          | chase                            | 9           |

HP and damage scale with time (see GAME_BALANCE). Elites get ×7 HP, ×6 XP, an outline, a
guaranteed chest and one affix: **swift**, **armored** (−30 % damage taken), **regenerating** or **giant**.

## Bosses (6)

| Boss                   | HP   | Phases | Patterns                                     |
| ---------------------- | ---- | ------ | -------------------------------------------- |
| Mutant King            | 2800 | 2      | fan, summon, charge → + ring                 |
| Toxic Titan            | 3000 | 2      | toxic zones, fan → + ring, summon            |
| Mechanical Abomination | 2900 | 2      | laser, summon, ring → + fan                  |
| Frost Giant            | 3100 | 2      | ice zones, ring → + charge, summon           |
| Inferno Beast          | 2850 | 2      | charge, ring, fire zones (faster in phase 2) |
| Zombie Commander       | 3300 | 3      | summons, fan, ring, laser                    |

Every attack is telegraphed (cone, line or circle warnings). Phase transitions give a short
invulnerable pulse and are announced. The boss bar shows name and phase.

## Maps (6)

| Map               | Final boss             | Mini boss              | Hazard                    | Reward × | Unlock         |
| ----------------- | ---------------------- | ---------------------- | ------------------------- | -------- | -------------- |
| Abandoned City    | Mutant King            | Zombie Commander       | –                         | 1.00     | default        |
| Dark Forest       | Toxic Titan            | Mutant King            | – (dense trees)           | 1.10     | First Survivor |
| Secret Laboratory | Mechanical Abomination | Toxic Titan            | laser sweeps              | 1.15     | account Lv 3   |
| Frozen Town       | Frost Giant            | Mutant King            | ice patches, low friction | 1.20     | account Lv 5   |
| Desert Wasteland  | Inferno Beast          | Frost Giant            | fire zones                | 1.25     | account Lv 7   |
| Space Colony      | Zombie Commander       | Mechanical Abomination | meteors                   | 1.35     | account Lv 9   |

Each map has its own palette, obstacle layout (seeded, never blocking the spawn) and enemy bias.

## Random events (10)

Supply Drop, Gold Rush (×3 gold), Double XP, Elite Invasion, Blood Moon (stronger enemies, better
rewards), Meteor Shower (meteors hit zombies too), Emergency Recovery (medkit), Weapon Discovery
(a new-weapon-only level-up), Mystery Chest, Sandstorm (less visibility and speed). Events are
checked every 9 s with a 55 % chance, have cooldowns, never stack the same event, and are
announced with a banner.

## Modes (6)

| Mode            | Rules                                                                                                                              | Unlock         |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Classic 180     | the standard run                                                                                                                   | default        |
| Daily Challenge | date-seeded: fixed character, map and seed, banned weapons, no meta bonuses, daily best, ×1.2 coins                                | default        |
| One Weapon      | only the starting weapon; passives still allowed                                                                                   | default        |
| Endless         | no timer; a new boss every 120 s with growing HP; survival counts after 180 s                                                      | First Survivor |
| Boss Rush       | 6 free level-ups, then 3 bosses back to back with growing HP                                                                       | First Survivor |
| Hardcore        | ×1.15 enemy & boss HP, ×1.2 damage taken, ×1.1 spawn rate, no healing drops / regeneration / recovery, no meta bonuses, ×1.5 coins | First Survivor |

## Progression

- **Coins** come from time survived, kills, bosses, victory and map multiplier. Spend them on characters and permanent upgrades.
- **Permanent upgrades:** Max HP (+6/level), Pickup radius (+6 %), Reroll (+1), Starting gold, Extra first choice.
- **Account level** comes from account XP and unlocks maps and characters.
- **14 achievements**, each with a coin reward: First Survivor, Zombie Slayer (1,000 kills), Exterminator (10,000), Untouchable,
  Last Second Hero, Metamorphosis, Evolution Master, Drone Commander, Fire Lord, Frost King,
  Boss Hunter, Weapon Collector, Minimalist, Boss Slayer.
- **Statistics:** lifetime totals, personal best per mode, the last 30 matches, and local-only analytics
  (pick and offer rates, death causes and times, boss clear rates) shown in the Statistics screen.

## Feedback & accessibility

Hit flash, knockback, damage numbers (toggle), crit colours, screen shake (toggle, off with reduced
motion), procedural SFX with per-sound throttling and a voice cap, procedural music, separate SFX / music volume and mute,
quality presets plus auto-adaptive quality, colour-coded and shape-coded telegraphs, large touch targets.
All strings are in zh-TW and EN. The browser language picks the default.
