# SPEC 2: SDK foundation (tasks)

Each task ended with: `tsc`, `vitest --run`, `forbidden-scan`, `npm run build`, `opengame check . --build`.

- [x] 1. `src/core/platform/ogMessages.ts` and `tests/ogMessages.test.ts` (R8). The test parses the installed SDK's error table and fails if a documented code has no message.
- [x] 2. `src/platform/ogService.ts` and `tests/ogService.test.ts` against a mock SDK, 34 tests (R1 to R8, R11, R12, R14).
- [x] 3. `src/platform/og.ts` singleton and `tests/ogIsolation.test.ts` (R15).
- [x] 4. `AudioEngine.setHostMuted`, `src/core/audio/masterGain.ts` and its test (R9).
- [x] 5. Wired `main.ts` and `Game.ts`: start, ready, host pause, host mute, run events (R1, R2, R9, R10, R11).
- [x] 6. `dev:og` script, and `?og-dev-player` forwarding in the service (R13).
- [x] 7. Browser verification under `opengame dev` and on a plain server; size impact recorded in `docs/PERF_BASELINE.md`.
- [x] 8. Findings logged in `docs/OG_FINDINGS.md`. PR opened (see the PR for the final link).

## Verified in a real browser (headless Chromium, software GL)
- Plain static server, no SDK mock: mode `offline`, title playable, no page errors, no external requests.
- `opengame dev`: mode `local`; guest is `dev-guest`; `requestSignIn()` produced an `onChange` to `dev-account` / handle `dev`; `?og-dev-player=signed-in` and `no-handle` gave the expected players and capabilities.
- Host mute: master gain 0.7, then 0 on host mute, then 0.7 on host unmute. With the player's own mute on, host unmute stayed at 0. `chagy.muted` was not written by host mute.
- Host pause: a run in progress went to `paused` and stayed there until the player pressed Resume.
- Events: the SDK received `run_start`, `run_end` (props `level`, `mode`, `score`, `duration_ms`, `result`) and exactly one `sdk_ready`.

## Not verified here
- Hosted behaviour (`connected: true`): real `onPause` and `onHostMute` events from the OpenGame page. The local mock never emits them; they are covered by unit tests only. Check in a private preview (SPEC 10), which needs the owner's approval to deploy.
- `sdk_ready` reported `duration_ms: 5575`. That was measured on software rendering. The platform's own time-to-playable limit is 10 s and is not representable here.
