# SPEC 3: Leaderboards, runs, columns, modes, career XP (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 3; OpenGame guides "Add a leaderboard" and "Leaderboards with columns, modes and runs". Owner-approved caps (2026-12-10): score max 1,000,000, time max 7,200 s.

Scope: board declarations in `opengame.json`, a run-end submission flow, a Leaderboards screen, a level and XP line in the main menu. Not in scope: Challenge runs (SPEC 6 adds the seed and invite flow; the `challenge` mode value is declared now), avatar portraits in rows (SPEC 4).

## Requirements (EARS)

R1. THE SYSTEM SHALL declare in `opengame.json` a `zone_score` board (`keep: "runs"`, `runsPerPlayer: 20`, score 0 to 1,000,000) with columns mapped to stats the game really tracks, a `mode` variant (`standard`, `daily`, `challenge`), and a `career` board fed from it that sums the score as XP, with the same variants.

R2. THE SYSTEM SHALL keep every declared board and column within the platform limits: at most 25 boards, 8 columns per board, 3 variants, 48 tag combinations, labels of at most 24 characters, and a career board with no `min` or `max`.

R3. WHEN a run ends with a score above 0, THE SYSTEM SHALL submit it once with `submitRun`, tagged with the run's mode, with every stat a finite whole number clamped into its column's range.

R4. THE SYSTEM SHALL clamp the score and every stat itself before submitting, because a `clamped` run is not shown on the board.

R5. WHEN the run is submitted, THE SYSTEM SHALL show "Saving score…", then "Saved" on success, or "Score not saved. Keep playing." on any failure, and SHALL NOT show an error code or reason.

R6. WHEN the run is a new personal best and the receipt says `best` with `state: "ok"`, THE SYSTEM SHALL show a new-best celebration.

R7. IF the platform answers `rate_limited`, THEN THE SYSTEM SHALL retry once after 60 seconds and SHALL NOT retry again or submit the same run twice.

R8. WHILE the game is offline (no leaderboards capability), THE SYSTEM SHALL keep only the local best score, SHALL send nothing, and SHALL hide the Leaderboards button and the level line.

R9. WHEN the player opens Leaderboards, THE SYSTEM SHALL show a tab for All and for each mode, a switch between top runs and career, sortable column headings, the top 100 rows, and an "around me" view of 10 rows either side.

R10. THE SYSTEM SHALL draw headings, tabs and formats from the board's `shape` in each response, not from a copy in the game.

R11. THE SYSTEM SHALL mark the player's own row by matching the rank from `me()`, SHALL NOT rely on `isMe` from `top()`, and SHALL show `name ?? "Guest"`.

R12. THE SYSTEM SHALL label scores as reported by the game and not verified, and SHALL NOT imply they are verified.

R13. WHEN the main menu is shown on OpenGame, THE SYSTEM SHALL read `og.player.stats()` and show the player's level and XP, with `level = floor(xp / XP_PER_LEVEL) + 1`, and SHALL read it again after each run and on each player change.

R14. IF a leaderboard read fails, THEN THE SYSTEM SHALL show a short plain message with a retry, and the game SHALL stay playable.

R15. THE SYSTEM SHALL close the Leaderboards screen with Escape or its close button, without pausing, resuming or starting a run.

R16. THE SYSTEM SHALL keep the screen usable from 1024×640 up, with mouse and keyboard only.

R17. THE SYSTEM SHALL pass `opengame check . --build` with every finding either absent or logged, and `scripts/forbidden-scan.mjs` with no hit.
