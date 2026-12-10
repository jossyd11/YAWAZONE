# SPEC 3: Leaderboards (tasks)

Each task ends with `bash /projects/sandbox/.og-cli/verify.sh` (tsc, vitest, forbidden-scan, build, `opengame check . --build`).

- [x] 1. Declare `zone_score` and `career` in `opengame.json` (R1, R2). Run `opengame check` and read its board findings.
- [x] 2. `src/core/leaderboard/boards.ts` and a test that reads the real manifest (R2, R3, R4, R13).
- [x] 3. `src/core/leaderboard/format.ts` and `viewModel.ts` with tests (R9 to R12).
- [x] 4. `ogService` boards facade and tests (R3, R5, R8, R14).
- [x] 5. `src/platform/runSubmitter.ts` and tests: once only, retry once on `rate_limited`, new-best rule (R3 to R7).
- [x] 6. `Game.onRunEnd` payload, results-screen status line, new-best banner, wiring in `main.ts` (R3, R5, R6).
- [x] 7. Leaderboards overlay: `LeaderboardUi`, markup and CSS, title and results buttons (R9 to R12, R14 to R16).
- [x] 8. Level and XP line in the main menu (R13).
- [x] 9. Browser verification under `opengame dev` and offline; screenshots at 1024×640 and 1280×720 (R5 to R16).
- [x] 10. Log findings, update docs, open the PR.

## Verified in a real browser (headless Chromium, software GL)
- Offline (plain server): buttons and level line hidden, zero calls to the board facade, local best still saved (`chagy.best` = 4321).
- `opengame dev` mock, through the SDK: an in-bounds run is `ok`; `me()` matches; a worse score does not replace the best; a better one does; a score of 2,000,000 comes back `clamped` with `best: false` (so clamping in `buildRun` is needed); an undeclared stat is dropped and named in `ignored`; an undeclared tag and a submit to the career board are refused with `invalid_run`; reads with a mode filter differ (daily shows the run, standard is empty); sorting by an undeclared column is refused.
- Screen: tabs All, Standard, Daily, Challenge and the headings come from the response shape; career headings are XP, Runs, Hostiles down, Best run; the player's row is marked by rank; Around me works; clicking a column heading sorts by it; a hostile player name renders as plain text (0 injected elements, script did not run); a failed read shows "Could not load scores. Keep playing." with a retry; Escape closes it without changing the game phase; it opens from the title and from the results screen.
- Run end: first run shows "New best! Saved"; a lower second run shows "Saved"; the line clears when a new run starts; `chagy.best` stays 3000.
- 1024×640: the panel fits the window with the close button visible.

## Not verified here
- Hosted behaviour: the `opengame dev` mock keeps one entry per board and no career rows. So these are untested: replacing the lowest run past 20 runs, career XP and the level line (hidden in local play by design), the Career tab with data, sort order by `time` across several rows, `best` semantics on a `runs` board, preview scores staying on the preview board, and names for a guest versus a signed-in player with a handle (the mock names both `dev`). They need a private preview, which needs the owner's approval to deploy.
- The 60-second `rate_limited` retry runs only in unit tests (fake timers). The platform cannot be made to rate-limit locally.
- The Time column heading click was not exercised (my script clicked a different heading). The handler is the same for every column and the Squirrels freed heading did sort.
