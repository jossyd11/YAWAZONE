# SPEC 3: Leaderboards (design)

## Board declaration (`opengame.json`)

`zone_score`: label "Top runs", `order: desc`, `min: 0`, `max: 1000000`, `scoreLabel: "Score"`, `format: integer`, `keep: runs`, `runsPerPlayer: 20`.

| Column | Label | Format | Range | Source in the game |
|---|---|---|---|---|
| `kills` | Hostiles down | integer | 0 to 5,000 | `stats.kills` |
| `tier` | Tier | integer | 0 to 4 | `tier` (the game has no waves; tier is the escalation step) |
| `flow` | Best flow | integer | 0 to 1,000 | `flow.best` |
| `freed` | Squirrels freed | integer | 0 to 99 | `freedCount` |
| `time` | Time | duration_s, `order: asc` | 0 to 7,200 (owner-approved) | run duration in seconds |

Variant `mode` ("Mode"): `standard`, `daily`, `challenge`. That is 4 combinations (3 values plus one), under the limit of 48.

`career`: `keep: career`, `from: zone_score`, `scoreAgg: sum`, `scoreLabel: XP`, same `mode` variant. Columns: `runs` (count), `kills` (sum of `kills`), `best` (max of `score`). No `min` or `max`.

## Pure core (`src/core/leaderboard/`)
- `boards.ts`: constants (`SCORE_MAX`, per-column ranges, `XP_PER_LEVEL = 5000`), `buildRun(input)` that clamps and floors every number, `levelInfo(xp)`, and `RunMode`. XP_PER_LEVEL is a game rule, tunable without touching stored XP. 5,000 is about one decent run, since a kill is worth 100 to 650 points before multipliers.
- `format.ts`: cell formatting by column `format` (`integer`, `number`, `duration_s`, `duration_ms`, `percent`, `distance_m`), name fallback `name ?? "Guest"`, own-row match by rank.
- A test reads the real `opengame.json` and asserts R1 and R2, and that `buildRun`'s stat keys equal the declared column keys and its clamps equal the declared ranges. The manifest and the code cannot drift apart silently.

## Platform layer
- `ogService` gains a `boards` facade: `submitRun`, `top`, `me`, `around` and `playerStats`, each returning `OgResult`, each gated on the `leaderboards` capability (offline answers `unavailable` without calling the SDK) and each mapping SDK error codes to plain sentences.
- `src/platform/runSubmitter.ts`: `createRunSubmitter(service, scheduler)`. Submits a finished run once (guard by run id), reports `saving`, `saved`, `new-best` or `not-saved` through a callback, retries a `rate_limited` result once after 60 s, and never submits the same run twice. Skips runs with score 0 (nothing to rank, and fewer calls).
- Deviation from the brief: "celebrate when `best && state === "ok"`" fires on every run until 20 runs are stored, because on a `runs` board `best` means "kept". The celebration additionally requires that this run beat the previous personal best on this device, which the game already tracks (`chagy.best`).
- The submitted score is the run score the player sees on the results screen (`stats.score`) for all modes, so Standard, Daily and Challenge are comparable on one scale. The Daily summary score (`computeScore`, with its own caps) stays local.

## UI
- `index.html`: a `#boards-overlay` (`data-overlay`, like the document overlay) with tabs, a board switch, a table and an around-me button; `#end-save` line and `#btn-boards` on the results panel; `#btn-boards-title` and `#title-level` on the title.
- `src/ui/LeaderboardUi.ts` (DOM) over `src/core/leaderboard/viewModel.ts` (pure: turns a page and rank into rows and headings). The DOM class does no formatting itself.
- Tabs and headings come from `page.value.shape`. The first read has no filter, so the shape is available before tabs are drawn.
- Escape closes the overlay in the capture phase before the game sees it (as `DocPages` does). The Android back button closes it because it is a `[data-overlay]`.
- Width: a table that scrolls horizontally inside the panel at 1024 px, and the panel is `max-height` bound with its own scroll.
- Footer line: "Scores are reported by the game and are not verified."

## Wiring
`Game.onRunEnd` already fires once per run (SPEC 2). Its payload grows by `kills`, `flow`, `freed` and `newPersonalBest`. `main.ts` passes it to the submitter and the UI. `Game` gets no leaderboard code.

## What local play can and cannot test
The `opengame dev` mock keeps one entry per board (best by score) and no career rows. So these brief tests can only be checked hosted: over-`runsPerPlayer` replacement, career XP, preview scores staying on the preview board. They need a private preview, which needs the owner's approval. The rest run in the browser against the mock: in-bounds is `ok`, `me()` matches, a worse score does not replace the best, a filter changes the read, sort by `time` puts the fastest first, names for guest and signed-in.

## Risks
- A forged number inside the bounds still appears. The UI says scores are not verified.
- `top()` is cached for 30 s, so a just-saved score may not appear at once. The screen says "Your newest run can take up to 30 seconds to appear."
