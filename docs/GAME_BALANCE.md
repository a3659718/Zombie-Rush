# Game Balance

All numbers live in `src/config/*.config.ts`. `DEFAULT_BALANCE` (`balance.config.ts`) holds the
tunable global values. The **Balance Lab** (`/?lab`) edits a copy live, runs headless simulations,
and imports / exports it as JSON. The Daily Challenge always uses the default balance.

## Targets

| Goal                                      | Target                                                        |
| ----------------------------------------- | ------------------------------------------------------------- |
| First level-up                            | within ~10 s                                                  |
| Level at 1:00 / 3:00                      | ~8 / ~18–22 for a decent player                               |
| First evolution                           | possible from the mini boss chest at 1:15; common by the boss |
| Normal-difficulty clear rate (new player) | survive often in the City, lose on later maps until upgraded  |
| Boss fight                                | readable: ≤110 normal enemies alive during the final boss     |

## Formulas

```
xpToNext(level)   = round(4 + 4.2·(level−1) + 0.09·(level−1)²)
enemyHp(t)        = baseHp · (1 + 0.008·t + 0.00003·t²) · difficulty.hp · events · mode
enemyDamage(t)    = baseDmg · (1 + t/320) · difficulty.damage · events · mode
playerDamageTaken = max(1, dmg · difficulty.damage · events · (hardcore ? 1.2 : 1) − armor), then 0.12 s i-frames
spawn budget/s    = stage.budgetPerSec · difficulty.spawn  (capped at 60 stored)
coins             = (gold + outcomeBonus[victory 120 | survival 60] + kills/25 + 20·bossKills) · map.rewardMult · difficulty.reward · mode (hardcore 1.5, daily 1.2)
accountXp         = kills/4 + time/2 + (victory 100 | survival 50) + 20·evolutions
```

At t = 180 s, enemies have ×2.41 HP and ×1.56 damage compared with t = 0.

## Stages (Horde Director)

| From  | Budget/s | Max alive                      | New enemy types                          | Elite chance |
| ----- | -------- | ------------------------------ | ---------------------------------------- | ------------ |
| 0 s   | 1.7      | 45                             | walker                                   | 0            |
| 30 s  | 3.1      | 90                             | runner, crawler                          | 0            |
| 60 s  | 4.8      | 140                            | tank, spitter, shield                    | 1.2 %        |
| 90 s  | 6.8      | 190                            | exploder, toxic, ice; directional hordes | 1.5 %        |
| 120 s | 9.0      | 240                            | summoner, mutant                         | 2 %          |
| 150 s | 6.0      | 150 (110 while the boss lives) | –                                        | 0.8 %        |

Difficulty: Easy ×0.75 HP, ×0.65 damage, ×0.85 spawn, ×0.8 reward. Hard ×1.35 / ×1.35 / ×1.15 / ×1.5.

Bosses: 2800–3300 HP (mini boss: ×0.32 HP, phase 1 only, at 75 s; final boss at 150 s with a
2.5 s warning).

Level-up weights: rarity weights common 100 / uncommon 70 / rare 42 / epic 22 / legendary 10
(non-common weights scale with Luck). Owned weapon upgrades ×1.6. Passives needed for an owned
weapon's evolution ×2.2. New weapons are favoured while the player has fewer than 3.

## Tuning history

| Problem found by simulation                        | Change                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------- |
| Level-ups too slow (Lv 8 at 3:00)                  | XP curve lowered to base 4 / linear 4.2 / quad 0.09                        |
| Bosses unkillable by mid builds (6000+ HP)         | Boss HP down to 2800–3300; mini boss ×0.32                                 |
| Late-game enemy HP outscaling weapons              | HP scaling reduced to 0.008·t + 0.00003·t²                                 |
| Spawn walls at 2:00                                | Stage budgets reduced to 1.7 / 3.1 / 4.8 / 6.8 / 9 / 6                     |
| Frost Aura and Energy Shield never killed anything | Frost Aura dmg 7, cd 0.45, area 92; Energy Shield dmg 15, cd 1.15, area 78 |
| Boss fights unreadable                             | Normal enemies capped at 110 while a final boss is alive                   |

## Headless simulation results (2026-12-05)

The **AutoPlayer** bot (`src/game/sim/AutoPlayer.ts`) circle-strafes, picks upgrades by simple rules
and does not dodge telegraphs. It plays worse than a human, so treat these numbers as a lower bound
on difficulty for players, not as true win rates. Normal difficulty, 3 seeds per row. Results are
listed as outcome : time / level / kills / boss HP left.
v = victory, s = survival, d = defeat.

### Characters on Abandoned City

| Character  | Seed 1                                       | Seed 2                      | Seed 3                        |
| ---------- | -------------------------------------------- | --------------------------- | ----------------------------- |
| Rookie     | s 180 s · L22 · 1062 · boss 81 % (evolved)   | s · L19 · 996 · boss 93 %   | d 143 s · L14                 |
| Gunslinger | **v 157 s** · L17 · 0 damage taken (evolved) | **v 175 s** · L20 (evolved) | s · L15 · boss 81 %           |
| Engineer   | d 137 s · L14                                | s · L21 · boss 98 %         | s · L18 · boss 76 % (evolved) |
| Scientist  | s · L18 · boss 59 %                          | d 130 s · L14               | s · L20 · boss 97 %           |
| Ninja      | s · L21 · boss 75 %                          | s · L14 · boss 100 %        | d 147 s · L13                 |
| Pyromancer | s · L21 · boss 63 % (evolved)                | d 143 s · L14               | d 137 s · L13                 |
| Guardian   | s · L18 · boss 89 %                          | s · L17 · boss 88 %         | s · L17 · boss 95 %           |
| Frost Mage | s · L16 · boss 90 %                          | s · L20 · boss 86 %         | s · L14 · boss 92 %           |

### Rookie on every map

| Map               | Seed 1                      | Seed 2        | Seed 3                      |
| ----------------- | --------------------------- | ------------- | --------------------------- |
| Abandoned City    | s · L22                     | s · L19       | d 143 s                     |
| Dark Forest       | s · L19 · boss 36 %         | d 163 s · L20 | s · L14                     |
| Secret Laboratory | **v 162 s** · L20 (evolved) | d 126 s       | d 132 s                     |
| Frozen Town       | **v 167 s** · L20 (evolved) | d 94 s        | **v 157 s** · L20 (evolved) |
| Desert Wasteland  | d 116 s                     | d 111 s       | d 152 s                     |
| Space Colony      | s · L21 · boss 85 %         | d 114 s       | d 157 s                     |

### Reading the results

> Superseded: these conclusions came from 3 seeds per row. See the 0.3.0 section below for
> larger samples.

- The difficulty curve works as intended: the starting map is survivable, and later maps (which
  unlock with account level, i.e. after meta upgrades) kill a fresh Rookie more often.
  **Desert Wasteland is the outlier** (0/3 for the bot): fire zones plus the Inferno Beast's charges
  punish a bot that does not dodge. It needs human playtesting before any nerf.
- **Gunslinger is the strongest character** (2 victories out of 3, one with no damage taken). Watch
  this in real play; candidate nerfs are starting the pistol at Lv 1 or lowering its tag bonus.
- **Pyromancer** is on the weak side (2 defeats out of 3).
- Victories mostly come with an evolution. Evolutions are the main power spike, as designed.
- Final bosses are rarely killed by the bot because it kites at ~300 px and wastes uptime.
  Humans finish bosses more often; collecting real data on that is on the roadmap.

Reproduce with:

```powershell
$env:CHARS="rookie,gunslinger,engineer,scientist,ninja,pyromancer,guardian,frostMage"; $env:MAPS="city"; $env:SEEDS="3"; npm run sim
```

Results are also written to `perf-results/balance.json`.

## 0.3.0 tuning (2026-12-12): characters and 4 new evolutions

The 2026-12-05 tables above used **3 seeds per row**, which turned out to be mostly noise. With
12–24 seeds the variation is still about ±2 clears out of 12, so only large, repeated differences
are treated as real. Below, "cleared" means survival or victory. AutoPlayer, Abandoned City, Normal.

### New evolutions: matched to 1.7–2.5× their Lv 5 base weapon

DPS was measured against 80 immortal, frozen targets placed 50–450 px from the player, so short-
range weapons (auras, orbits) are measured fairly. The dense layout favours area weapons.

| Evolution                | Recipe                         | Base Lv 5 DPS | Evolved DPS | Ratio |
| ------------------------ | ------------------------------ | ------------- | ----------- | ----- |
| Shadow Storm             | Shuriken + Rapid Fire          | 392           | 929         | 2.4×  |
| Singularity Core         | Plasma Orb + Maximum HP        | 337           | 797         | 2.4×  |
| Tesla Storm (also slows) | Electric Field + Pickup Radius | 592           | 1030        | 1.7×  |
| Fortress Battery         | Auto Turret + Attack Power     | 162           | 404         | 2.5×  |

For reference, existing evolutions range from 1.1× (Absolute Zero, which mainly slows / freezes)
and 1.2× (Gatling Storm) up to 3.5× (Infinite Blades); evening those out is a possible follow-up.

**Lesson:** the evolution passive matters beyond the evolution itself. While a weapon is held, its
evolution passive is offered ×2.2 more often, crowding out other picks. With Shuriken + Critical
Chance and Plasma Orb + Attack Power, Ninja and Scientist each lost about 2 of 12 clears because
survival picks were crowded out (confirmed by removing the two recipes). Recipes were changed to
Rapid Fire and Maximum HP. HP Regeneration was avoided because it is never offered in Hardcore.

### Character changes

| Character  | Change                                                                             |
| ---------- | ---------------------------------------------------------------------------------- |
| Gunslinger | damage multiplier 1.15 → 1.08 (keeps Lv 2 pistol, crit, attack speed)              |
| Pyromancer | HP 95 → 115, armor 0 → 1, fire bonus +25 % → +35 %, Flame Burst cooldown 15 → 12 s |
| Ninja      | HP 85 → 95 (offsets the higher-risk Shadow Storm build)                            |

### Results, 12 seeds each (cleared / 12)

| Character  | 0.2.1            | 0.3.0 | Notes                                                               |
| ---------- | ---------------- | ----- | ------------------------------------------------------------------- |
| Rookie     | –                | 11    |                                                                     |
| Gunslinger | 11 (2 victories) | 10    | nerf worked: fewer boss kills, still strong                         |
| Pyromancer | 7                | 10    | 1 victory                                                           |
| Guardian   | –                | 10    |                                                                     |
| Scientist  | 8                | 9     |                                                                     |
| Frost Mage | –                | 9     |                                                                     |
| Ninja      | 10               | 6     | 24 seeds before the HP change: 20 → 15 cleared, but victories 1 → 4 |
| Engineer   | 7                | 4     | config unchanged; lowest in every run (7, 5, 6, 4)                  |

**Open issues for human playtests:** Engineer is consistently the weakest for the bot (its drones
and turrets do little early damage), and Ninja is now boom-or-bust. The bot does not dodge, which
undervalues fast, fragile characters, so these two need real player data before further changes.

## Local analytics

The Statistics screen shows the device's own data: pick rate versus offer rate per upgrade, damage
per weapon, death causes and times, boss attempts and clears, outcomes and level distribution.
Nothing is sent anywhere; this is the data to look at during playtests.
