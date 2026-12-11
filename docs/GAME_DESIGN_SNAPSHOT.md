# Game design snapshot

YAWAZONE (code name "Chronicle of CHAGY"), taken 2026-12-10 from the code at commit `5fe7b4b`, not from the README. Line numbers refer to that tree.

**How this was checked.** Constants and structure were read from the code. I re-checked these against the source myself: `TIER_KILLS`, `ENEMY_STATS`, `DEBT_MAX` and `BACKLASH_RESET`, `PLAYER_MAX_HP`, `outcomeFor`, that `SocialFeature.endRun` returns `null` for a normal run, that `waves.ts` composition is unused, and that `src` has no gamepad code. The other numbers (weapon, power-up, boss, drop and mission values) come from a read-only code review and were not individually re-checked.

> **Changes since this snapshot (SPEC 2 to 9, 2026-12-10 and 11).** Points 2, 3 and 5 below are no longer true. Killing MARU now ends every run in victory (the boss win feeds the leaderboard); every run submits its score to the boards; there is a volume control, key rebinding, a Settings screen, a Credits screen and a first-run tutorial. New since: three run missions and a 1-of-3 upgrade at each tier-up with synergies; a persistent mission board, a coin shop and cosmetics; Daily and friend-challenge worlds; the player's OG as a companion; OG Radio; reduced-motion and shape cues. See `docs/ARCHITECTURE.md` and `.kiro/specs/`. The rest of this file is left as it was taken.

## Things that differ from what the README or the brief suggests

1. **There are no waves.** The game is an open-world, tier-based free-roam game. `src/core/waves.ts` (`FINAL_WAVE = 5`, `waveComposition`, `spawnQueue`) is not called from the live game. Only `EnemyKind` and `THREAT` are imported from that file. The brief's `wave` column has no equivalent except `tier` (0 to 4).
2. **A normal run has no win.** It ends only on death (loss) or END RUN (`finish(true,'retire')`, `Game.ts:706`). Killing MARU in a normal run does not end it, and the boss re-arms after 300 s.
3. **Only Daily runs have a score pipeline.** `RunSummary` and `computeScore` run for Daily runs. For normal runs `SocialFeature.endRun` returns `null` (`SocialFeature.ts:146-154`), and only `best` (raw score) is saved locally.
4. **No gamepad support.** No `gamepad` or `getGamepads` anywhere in `src`. The brief calls a controller optional.
5. **No key rebinding and no volume slider.** Bindings are hard-coded `e.code` values, and master volume is fixed at 0.7 with a mute toggle.
6. **Region progression and rescue-chamber data are unused.** `src/core/regions/*` (15 region definitions, 16 main missions, shards and unlocks) and `RescueMachine` are not wired into `Game.ts`. `chagy.save` is never read or written in the shipped game.

## Core loop

`Game.frame` (`Game.ts:1158-1213`) runs on `requestAnimationFrame` with `dt` capped at 0.05 s. Phases are `title`, `playing`, `paused`, `ended` (`Game.ts:133`). Each step updates world, player, echo, enemies, rift cages, squad, vehicles, bullets, pickups, power-ups and pizzas.

Moment to moment: move, dash, shoot or melee, kill robots, and manage **Time Debt**. Materializing a weapon, dashing and echoing add debt. Kills build **Flow**. A Flow streak earns power-ups. Shards, contracts and tier-ups pay debt back. At debt 100 a **Temporal Backlash** hits (20 damage, 1.1 s stun, enemies knocked back, debt reset to 45). Higher debt stages raise damage dealt, damage taken and score.

Each run: start in the campus at `START` (x0, z96), fight patrols and camps that scale with kills (tier), free caged squirrel allies, take contracts, find pizza slices, and from tier 3 take on the boss MARU at the lair.

## Controls (`src/game/input.ts`, binds in `Game.ts`)

| Input | Action | Values |
|---|---|---|
| W A S D / arrows | Move | |
| Mouse position | Aim | cursor, no pointer lock |
| Left mouse (hold) | Fire; with no weapon, punch | |
| Right mouse (hold) | Scope sniper; otherwise orbit camera | |
| Middle drag, wheel | Orbit camera, zoom | |
| Space | Dash | speed 21, 0.2 s, cooldown 1.15 s, 3.5 debt, 0.3 s invulnerable |
| F | Melee (on a vehicle: ride strike) | 18 damage, range 1.9, cooldown 0.5 s |
| X | Punch | 11 damage, range 1.5, cooldown 0.32 s |
| C | Tap jump, hold levitate | |
| Z | Boost-hop | 0.6 s, height 2.6, cooldown 2.2 s, 4 debt |
| V (hold, release) | Visor beam | 10 to 70 damage, 1.1 s charge, cooldown 3.2 s |
| 1 to 7 | Materialize weapon | costs debt |
| E | Enter or leave vehicle | |
| G (hold) | Unbind a Rift Cage / hold PAKO bubble | |
| R, Q | Scrub glass; radio (in buggy) | |
| B, N, `,` `.` | Swap shoulder, recenter, orbit camera | |
| Shift | Handbrake | |
| Esc or P | Pause and resume | |
| Touch | Twin sticks and buttons, optional | on for coarse pointers or `?touch` |

Mouse and keyboard play the whole game. Touch is an extra. Focus loss resets input and pauses.

## Win and lose

| Outcome | Trigger |
|---|---|
| Lose (`robots`) | HP reaches 0 (`Game.ts:3171`). Max HP 100. No lives or respawn. |
| Lose (`collapse`) | A Backlash leaves HP at 0 or below (`Game.ts:3204`) |
| Retire | END RUN in the pause menu. Treated as a loss by `outcomeFor`. |
| Win (Daily only) | Kill MARU (`victory`, `Game.ts:2654`) |
| Timeout (Daily only) | 480 s of sim time. Outcome `timeout`, no win bonus. |

A finished run plays 1.8 s (loss) or 2.4 s (win) of slow motion, then shows the results screen.

## Enemies and boss (`src/game/enemies.ts:17-32`)

HP is scaled by `1 + 0.08 × tier` at spawn, except MARU.

| Kind | HP | Speed | Score | Attack |
|---|---|---|---|---|
| scrapper | 30 | 4.2 | 100 | lunge 10 damage within 2.0 m |
| drone | 22 | 4.4 | 150 | flies at 2.6 m, bullet 8 |
| trooper | 48 | 4.0 | 180 | bullet 6 |
| sentinel | 70 | 5.0 | 260 | dash hit 14 |
| tracker | 110 | 3.2 | 320 | fan of 3 bullets (7 damage), a 7-shot volley every third |
| brute | 170 | 2.4 | 400 | slam radius 3.8, 24 damage |
| colossus | 300 | 2.3 | 650 | charge 22, slam radius 4.4 for 28 |
| **MARU (boss)** | 1100 | 3.0 | 5000 | see below |

Ground attacks can be dodged by being airborne.

**MARU** spawns at the lair (x112, z-62) when the player is within 42 m and tier is 3 or more. Three phases at 66% and 33% HP, with 1.8 s invulnerability at each change. Ring attack (14 + 2 × phase bullets), fan from phase 2, slam in phase 3 (radius 5, 22 damage). Phase 2 adds 3 scrappers, again every 12 s. Phase 3 adds a spiral stream and blink slams. On death: +5000 score, 2 reward power-ups, −40 debt.

**Hazards:** lightning (18 to the player within 3 m), tornado, gunship strikes (city, tier 1+, 240 s cooldown, 18 damage), vehicle impacts, ruin pillars, shatterable glass spires, river and waterfall. The **dome** (x0, z-22, r20) is safe ground: heals 7 HP/s and removes 3 debt/s.

## Progression

- **Tiers** by total kills: `TIER_KILLS = [0, 8, 24, 50, 90]`, so tier 0 to 4 (`threat.ts:6`). Max live enemies `8 + 2 × tier`.
- **On tier up:** heal 20, −10 debt, one reward power-up, weapon unlocks.
- **Weapons:** pistol, scatter, lance at tier 0; hammer, sniper at tier 1; laser at tier 2; seeker at tier 3. Each costs 7 to 20 debt to materialize.
- **Enemy mix** by tier and region: drones, sentinels, trackers from tier 1; brutes and colossi from tier 2.
- **Threat director:** a patrol every 25 to 40 s (shorter with heat), camps with 150 s respawn. Heat rises 0.09 per kill and decays 0.018/s.
- **Regions** (8, free to roam, no gating): Biochemical Campus (start), Golden Savanna, YAWA ZONE city, Fractured Coast, Mend Dome District, Ashen Dunes, Rustworks, Pure Winter.

## Missions and objectives

Live contracts (`src/core/missions.ts`), rotating hunt → defend → survive, first one 6 s into a run:

| Contract | Goal | Reward |
|---|---|---|
| Cull (hunt) | 4 + 2 × min(tier,3) kills of a kind that scales with tier | +400 score, −8 debt |
| Hold the camp (defend) | Clear a camp's garrison | +600 score, −12 debt |
| Stand your ground (survive) | Stay within 16 m of the anchor for 45 s | +500 score, −10 debt |

Every 3rd contract grants a power-up. There is no failure state. Other objectives: free up to 5 caged squirrels per run (hold G, 2 at a time), find 6 pizza slices (+500 each, +2000 and a power-up for all six), open caches (+100 × rarity, respawn 150 s), shatter and scrub glass.

## Economy

There is **no persistent currency**. Everything below resets each run except `best`.

- **Kill score:** `round(enemy.score × debtStageMultiplier × flowMultiplier × (echoKill ? 1.25 : 1))`. Debt stage multipliers [1, 1.25, 1.5, 2]. Flow multiplier `1 + min(count, 20) × 0.04`, so at most 1.8.
- **Flow:** a 3.2 s window between kills, a power-up every 6th streak point. Any damage breaks it.
- **Time Debt:** 0 to 100, stages STABLE 0, FLICKER 25, FRACTURE 50, COLLAPSE 75. Bleeds off at 3/s after 2.5 s. Damage dealt ×[1, 1.08, 1.2, 1.4], damage taken ×[1, 1, 1.12, 1.3].
- **Pickups:** shard (−10 debt), repair cell (+15 HP), power orb. Drop chances depend on enemy kind (brute and colossus always drop a power orb). A pity timer gives an orb every 28 s of drought, at most 3 orbs live.
- **Power-ups:** Echo Shadow 24 s, Time Dilation 7 s, Overclock 12 s, Aegis 15 s (70-point shield), Slipstream 12 s, Chrono Nova (instant, 70 damage). The first Echo is guaranteed by the 4th kill.
- **Flat awards:** MARU +5000, Phase dodge +50, contracts, caches, pizzas.

## Results screen and run-end stats

Built in `showEnd` (`Game.ts:~1110-1151`). Row order: SCORE, BEST, HOSTILES DOWN, SQUIRREL KILLS, ECHO KILLS, ECHO STRIKES, ECHO SHOTS, BEST FLOW, GLASS SHATTERED, PIZZA SLICES, MARU, TIER, SQUIRRELS FREED, CACHES OPENED, GLASS SCRUBBED, POWER-UPS, PHASE DODGES, PEAK DEBT, BACKLASHES, TIME.

Only `best` is persisted for normal runs (`chagy.best`, clamped to 1e9). Daily runs also persist a summary in `chagy.social`.

### Candidate leaderboard stats for SPEC 3

| Candidate column | Source | Range seen in code | Note |
|---|---|---|---|
| score | `stats.score` | 0 to 1e9 clamp, not capped in play | Needs a `max` chosen with the owner. Daily score has a defined cap (`score.ts`). |
| kills | `stats.kills` | 0 to hundreds | |
| tier (stand-in for wave) | `tierFor(kills)` | 0 to 4 | There are no waves. |
| best flow | `flow.best` | 0 upward, multiplier caps at 20 | |
| time | `time − stats.started` | seconds. Daily capped at 480. Normal run uncapped. | Needs a `max` or a run cap. |
| peak debt | `debt.peak` | 0 to 100 | |
| backlashes | `debt.backlashes` | count | |
| squirrels freed | `freedCount` | 0 to 5 normally | |
| MARU defeated | `stats.maruDown` | boolean | Would need to be a 0/1 number. |

Daily score formula (`score.ts`): inputs clamped, then `runScore ×1 (cap 5,000,000) + alliesFreed ×1000 (cap 99) + enemiesDefeated ×10 (cap 9,999) + contracts ×500 (cap 999) + durationSec ×2 (cap 480) + 2500 if won`.

## Seeded randomness and social code (input to SPEC 6)

- `Rng` is mulberry32 (`src/core/rng.ts`). A normal run does not reseed it. A Daily run reseeds shared `rng`, the storm and the cage director.
- Daily seed: `hash32(utcDate + ':' + majorVersion)` (`dailySeed.ts`). `generateDailyChallenge` picks one of 7 modifiers (fire-season, low-gravity, double-allies, rain-day, glass-cannon, silent-night, time-surge), a contract order, a cage seed and a storm seed.
- Runs are not fully deterministic. Many render-side and gameplay calls draw from the same `rng`, so a seed fixes the start state, and player actions make it diverge.
- Existing share code and `?c=` deep link: 13 bytes, 18 base64url characters, checksummed but forgeable. It uses `location.origin + location.pathname`, which would be the `*.opengame.gg` URL on OpenGame. SPEC 6 must not share that URL.
