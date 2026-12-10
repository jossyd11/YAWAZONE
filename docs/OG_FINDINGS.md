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
