# OpenGame findings log

One row per finding from `opengame check`, handled per the repair loop (fault, then certainty, then smallest fix, then verify). CLI: `@opengamehq/cli` 0.13.17.

## Run 1: after Gate B, 2026-12-10

Command: `opengame check . --build --json`. Result: exit 0, `ok: true`, 43 files, 13,324,655 bytes. Three findings, all `state: inconclusive`, `certainty: heuristic`, `fault: game`, `retry: now`.

| # | Check | Evidence | Reading | Action | Status |
|---|---|---|---|---|---|
| 1 | `outbound-origin` | `about.html:33` links to threejs.org | A credit link in a static page. Nothing is fetched. The frame is sandboxed, so the click does nothing. | Keep the credit text. No code change. Route through `og.openLink` in SPEC 2 so the link works. | Accepted, revisit in SPEC 2 |
| 2 | `outbound-origin` | `about.html:34` links to capacitorjs.com | Same as 1. | Same as 1. | Accepted, revisit in SPEC 2 |
| 3 | `ice-server` | `assets/index-*.js:1` "names the relay r.present.stun" | False positive. `r.present.stun` is the stun duration of the PAKO "present" ability (`src/core/allies/pakoAbilities.ts:20`). `grep -rn "RTCPeerConnection\|iceServers\|STUN" src` finds no WebRTC code. | None. Heuristic finding, evidence read, no code touched. | Closed, no change |

No finding had `fault: platform`, so no retry guidance applied. No exit code 5 was seen.

## Pre-check note

The first `opengame check` ran before `opengame.json` existed and returned `manifest_missing` (exit 2, `next: opengame init .`). Fixed by `opengame init . --title "YAWAZONE"`. All other manifest fields are `auto`.

## Run 2: end of SPEC 1, 2026-12-10

Command: `opengame check . --build --json`. Result: exit 0, `ok: true`, 43 files, 13,324,655 bytes (identical to run 1: `@opengamehq/sdk` is installed but not imported, so the bundle did not change).

The same three findings returned with the same evidence and the same classification (`inconclusive`, `heuristic`, `fault: game`). Rows 1 to 3 above stand. No new finding, no `fault: platform`, no code changed in response.

Other verification in this run: `scripts/forbidden-scan.mjs` clean, `vitest` 51 files and 481 tests pass, `npm run build` succeeds.

## Runs 3 to 7: SPEC 2, after each change set, 2026-12-10

`opengame check . --build` ran after each of tasks 1 to 5 (messages, service, singleton, audio host mute, wiring). Every run exited 0 with `ok: true` and returned only the three findings above, unchanged in check, state, certainty, fault and evidence (the `ice-server` evidence moves with the chunk hash, `index-DBvAS-Dd.js` to `index-IWzsRiOC.js`, and still points at `r.present.stun`). No new finding appeared after the SDK entered the bundle. No `fault: platform` finding, so no retry guidance was needed.

| Run | After | Files | Bytes |
|---|---|---|---|
| 3 | task 1 and 2 (new files, not yet imported) | 43 | 13,324,655 |
| 4 | task 3 (singleton, not yet imported) | 43 | 13,324,655 |
| 5 | task 4 (audio host mute) | 43 | 13,324,829 |
| 6 | task 5 (wiring, SDK in the bundle) | 43 | 13,384,057 |
| 7 | final, with the debug hook | 43 | 13,384,068 |

Rows 1 to 3 of Run 1 still stand. Row 1 and 2 (the credit links in `about.html`) remain open: nothing in SPEC 2 opens external links, so `og.openLink` is not wired to them yet. They can be addressed in SPEC 7 (credits screen).

## Runs 8 to 15: SPEC 3, 2026-12-10

`opengame check . --build` ran after each of the ten SPEC 3 change sets. Every passing run exited 0 with the same three heuristic findings as before and no new one. The board declarations produced no finding. Two runs failed, both from my own code and both `fault: game`, `certainty: certain`, so I fixed the game as the repair loop says:

| After | Finding | Evidence | Fix | Result |
|---|---|---|---|---|
| Board facade tests | `build` failed, exit 1 | `tests/ogService.test.ts(54,16): TS7006 Parameter 'l' implicitly has an 'any' type` | Typed the mock's listener parameter. | Next run exit 0 |
| Run submitter | `build` failed, exit 1 | `src/platform/runSubmitter.ts(61,26): TS6133 'runId' is declared but its value is never read` | Removed the unused parameter from `attempt`. | Next run exit 0 |

The build command is part of `check --build`, so a type error shows up here as a `build` finding. No `fault: platform` finding, no retry guidance needed.

Board validation was tested on purpose: a copy of the manifest with a 30-character column label was refused by `opengame check` with `manifest_invalid` and the field path. So the check does validate the boards.

Bug found by a property test, fixed: `buildRun` accepted a score of 0.5 (above 0) and then floored it to a 0-point run. It now judges the score after flooring.

Final bundle: 43 files, 13,399,937 bytes.

## Runs 16 to 24: SPEC 4, 2026-12-10

`opengame check . --build` ran after each SPEC 4 change set. Every run exited 0 with the same three heuristic findings and nothing new, including after the lazy OG model chunk and the copied SDK example code entered the build. The `ice-server` evidence moves with the chunk hash and still points at `r.present.stun`. No `fault: platform` finding.

Final bundle: 44 files, 13,567,662 bytes.

Own findings fixed along the way (not platform findings): the isolation test caught a type-only SDK import in `ogModel.d.ts` (now routed through `og.ts`); the forbidden scan flagged a shirt-style id in the OG spec data (a garment name, not a payment provider), and that single file is now exempt from the payments rule only, with the reason in `scripts/forbidden-scan.mjs` (a payment word anywhere else in the folder still fails; tested).

## Runs 25 to 32: SPEC 5, 2026-12-10

`opengame check . --build` ran after each SPEC 5 change set. Every run exited 0 with the same three heuristic findings and nothing new, including after the SDK's radio client and picker entered the build. The `ice-server` evidence moves with the chunk hash and still points at `r.present.stun`. No `fault: platform` finding. Final bundle: 44 files, 13,594,059 bytes.

## Runs 33 to 44: SPEC 6, 2026-12-10

`opengame check . --build` ran after each SPEC 6 change set. One run failed, `fault: game`, `certainty: certain`, and I fixed it in the game as the repair loop says:

| After | Finding | Evidence | Fix | Result |
|---|---|---|---|---|
| `players` set in `opengame.json` | `manifest_invalid`, exit 1 | `players: Too small: expected number to be >=2` for `{ mode: "private", min: 1, max: 1 }` (the value the brief suggested) | Restored `"players": "auto"`. A value with `max: 2` would claim a two-player game. | Next run exit 0 |

All other runs exited 0 with the same three heuristic findings and nothing new. No `fault: platform` finding. Final bundle: 44 files, 13,600,371 bytes.

## Deploy 1: first private preview, 2026-12-10

Approved by the owner. Built from branch `opengame-jam/spec-6-challenges` (commit `ab5e17d`, which contains SPEC 1 to 6). Before the deploy: `forbidden-scan` clean, 669 tests pass, `opengame check . --build` exit 0.

- **Account note:** before deploying I found an older game on the account, "Yawa Zone: Last Broadcast", with status taken down ("Nobody can play this game now"). The owner said they deleted it or knew why it was gone, so the deploy went ahead as a new game. I did not link to it.
- **Result:** the deploy went to `ready` and `done: true`. The server checks returned one finding, `engine` (state `inconclusive`, certainty `heuristic`, `fault: unknown`, `retry: never`): "Built with Three.js r187. The playtest checks that it runs." By the repair loop `unknown` means no change is due and the review settles it. No code was changed. The three local heuristic findings were repeated (about.html credit links and the `r.present.stun` false positive), unchanged.
- **Review:** started by itself. Submission SUB-8649, state `playtesting` ("Playtesting your game on our test machine") when last read. Not yet entered in the jam (`jam: null`), not published. Only the owner can enter and publish, from the deploy's page.
- **Allowance after:** 4 of 5 deploys left today, 0 of 2 jam entries used.
- **Login:** the CLI was signed in only for this deploy, then logged out. The token was revoked and the stored login deleted.
- **Not done:** the hosted behaviour has not been played yet. See the checklist in `.kiro/specs/opengame-06-challenges/tasks.md` and the owner's notes. Update this section when the preview has been played and the review has finished.

## SPEC 7 slice A
- `opengame check . --build` exit 0, same 3 heuristic findings as before (two outbound links in about.html, one relay-name false positive). No new finding.
- Verified in Chromium (software GL): rebinding, swap, reset, volume buses, shake, credits layering, reload persistence, tutorial steps, skip, replay, offline reload. Not verified: the debt step ending by itself in a browser (software GL runs game time at roughly 3% of wall time; covered by unit tests), real devices, touch wording.

## SPEC 7 slice B
- `opengame check . --build` exit 0, same 3 heuristic findings. No new finding.
- Verified in Chromium (software GL): HUD missions and payment, picker (cards, hold, Esc, key and click), synergy card offered, max-health change, normal-run victory (cause `victory`, mode `standard`, VICTORY screen with mission and upgrade rows), Daily modifiers untouched and same cards for the same Daily, 1024x640 fit.
- Not verified: balance (no playtest of whether upgrades or the 750 bonus feel right), the Daily damage modifiers (glass-cannon) together with upgrades in a browser (the multipliers are separate factors; no combined run was made), touch picking on a device.

## SPEC 7 slice C
- `opengame check . --build` exit 0, same 3 heuristic findings. No new finding. The forbidden-content scan flagged a word in new code that the crypto rule matches; I renamed the type. No rule was changed.
- Verified in Chromium (software GL): fresh shop, seeded purchases and equipping, persistence across reload, cosmetics applied, starting upgrade in a normal run and not in a Daily, 0 coins for a short run, coins and board payment at run end, corrupt save repair, 1024x640 fit.
- Not verified: the OpenGame level unlocking items (needs the hosted page; offline rank was used), balance of prices and pay, the amber trail colour in a live dash (the colour is read from the equipped item; only the stored colour was checked), touch.

## SPEC 7 slice D
- `opengame check . --build` exit 0, same 3 heuristic findings. No new finding. Scanner clean.
- Verified in Chromium (software GL): motion policy for default, shake off, system reduced motion, and shake on with system reduced; hostile and enemy-fired bullets are diamonds; crosshair line styles; no visible text under 11px and nothing clipped or outside the window in title, Settings, Shop, run and results at 1024x640, 800x500 and 844x390 (touch). Slice B script re-run: still all pass.
- Found while testing: the run-missions list from slice B ran off the bottom of a short touch screen and sat over the thumb buttons. Fixed in this slice (left column, short wording).
- Not verified: colour vision itself (no simulation tool was used; the shape cue is by construction), a real device, hit-stop feel (only its scale is checked), gamepad (the game has none), iOS Safari.

## SPEC 8
- `opengame check . --build` exit 0, same 3 heuristic findings. No new finding. Scanner clean.
- `index.html` is still served uncompressed (24,112 bytes).
- Re-ran the earlier browser scripts after these changes (settings, offline, slices B, C, D): all pass.
- Found by the new soak and leak tools and fixed: pizza and cage meshes were never disposed (about 8 geometries a run), and lookup tables keyed by enemy kept dead enemies alive.
- Not verified: frame rate on a real GPU, GPU memory, first-download size against the 250 kB gzip budget (it is 426 kB, was 424 kB; see `docs/PERF_BASELINE.md`), a context loss while loading.

## SPEC 9: the repair loop as a tool

- New: `scripts/og-check.mjs` (`npm run og:check`) runs `opengame check . --build --json` and, for every finding, prints the fault, the certainty and what the loop says to do (game and certain: apply the smallest fix and run `verify`; game and heuristic: read the evidence first; platform: do not edit working code, follow `retry`; unknown: wait). A finding already read and accepted is listed from `scripts/known-findings.json` with the row of this file that explains it. **A finding that is not on that list is NEW and makes the tool exit 1** until it is read, decided, logged here and either fixed or added to the list. `--log` appends the run below.
- Accepted findings (the three in Run 1) are keyed by check, file (build hash and built-file line numbers removed) and text, so a new chunk hash does not make them look new, but a changed line in `about.html` does.
- Error handling the tool prints: exit 5 or `fault: platform`: no edits, follow `retry` and `retryAfterSeconds`; `upload_restarted`, `deploy_day_limited`, `upload_expired`: follow `next`, or `opengame deploy . --json --idempotency-key "retry-$(date +%s)"`; exit 4: wait; exit 3: sign in; exit 6: `opengame upgrade`.
- Pre-empts (before OpenGame sees them): `case-mismatch` and `missing-import` (`scripts/lint-filenames.mjs`, and inside the build `scripts/preempt.mjs`), `static_build_required` and `bare-import` (`scripts/preempt.mjs`), `ice-server` (`scripts/preempt.mjs`: real WebRTC relay terms fail; a property merely named `stun` is a noted look-alike). Each has a test that builds a small broken site and expects the right label (`tests/preemptCli.test.ts`).
- Found while building it: my first `bare-import` rule flagged three.js's warning text `from "srgb-linear"` and its `Color.from("srgb-linear")` method. Fixed by matching only the minified keyword forms. Recorded here because it is the kind of heuristic false positive the loop is about.
- `opengame deploy . --dry-run` builds, checks and packages without uploading. `npm run predeploy -- --rehearse` runs it after the other steps. It was run here, logged out: the dry run built, checked and packaged the game and uploaded nothing (it is local; it needs no login).

### Check run 2026-12-11 00:21 UTC (scripts/og-check.mjs --build), exit 0

| Check | Fault | Certainty | Where | Decision |
|---|---|---|---|---|
| outbound-origin | game | heuristic | about.html:33 | accepted: A credit link on a static page. Nothing is fetched. Kept as a credit. (docs/OG_FINDINGS.md, Run 1, row 1) |
| outbound-origin | game | heuristic | about.html:34 | accepted: A credit link on a static page. Nothing is fetched. Kept as a credit. (docs/OG_FINDINGS.md, Run 1, row 2) |
| ice-server | game | heuristic | assets/index-72jUsMlH.js:2 | accepted: False positive: r.present.stun is the PAKO present ability's stun time (src/core/allies/pakoAbilities.ts). The game has no WebRTC code. (docs/OG_FINDINGS.md, Run 1, row 3) |

Not verified in SPEC 9: a real upload (no login, and no deploy without the owner's yes), review and publish on the hosted side, and the hooks firing inside Kiro (they are written to the hook format; the hook script was fed the hook's JSON by hand and answered as designed: ordinary commands pass, a dry run passes, a deploy with a forbidden term in the repository is blocked with exit 2, a clean deploy gets an "ask").

## SPEC 10
- `opengame check . --build` exit 0, same 3 accepted findings (`npm run og:check`). Scanner clean. `npm run predeploy -- --rehearse` passes.
- QA found one real bug and it is fixed: on windows under about 940 px high the title screen was centred but taller than the window and could not scroll, so its top and bottom were cut off and the controls could not be reached. Fixed in `src/style.css`; `scripts/qa-windows.cjs` covers it at every size.
- Not verified: Firefox, Safari, Edge and real Chrome (the sandbox cannot run them); the hosted service for career XP, the real avatar images and the real invite address; peak memory and frame rate at 1080p (no GPU).


## Second private preview, 2026-12-11

Deployed on the owner's go-ahead ("READY, LET'S GO"), signed in as @jossyd11 by device login, from commit `1c5737e` (branch `opengame-jam/spec-10-qa-submission`, which contains the work of SPECs 2 to 10). `npm run predeploy` was READY first. Nothing was published, submitted or entered in the jam.

| Item | Value |
|---|---|
| Command | `opengame deploy . --wait --json` (31.6 s in all) |
| Game | public id `xtf5dfkbsu` (the same game as the first preview) |
| Release | `8092c595-d4f5-4843-b6ab-dc80d4c517e1` |
| Private preview | https://opengame.io/g/xtf5dfkbsu?preview=8092c595-d4f5-4843-b6ab-dc80d4c517e1 |
| Deployment page | https://opengame.io/settings/deployments/b85e806e-dda7-41e9-9654-94380005645d |
| Submission | SUB-9579, `jam: null` |
| Review | Playtesting, then **passed**: state `awaiting_details` ("Ready to publish"), outcome `publish`, no findings against the game |
| Allowance after | 2 of 5 deploys today; 0 of 2 jam entries |

One finding came back, and it is not a fault: `engine`, `fault: unknown`, `certainty: heuristic`, `retry: never`, "Built with Three.js r187. The playtest checks that it runs." The fix text says "Nothing to do", and the playtest did pass. No change was made.

The deploy page said the game would run at `https://zu9u8q6skukm.opengame.gg` once published. The game never shares that address (SPEC 6).

Signed out and the token revoked afterwards (`opengame logout`).
