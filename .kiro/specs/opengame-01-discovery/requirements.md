# SPEC 1: Discovery and baseline (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 1. Engine branch: JavaScript (Vite 8 + Three.js 0.187).

Scope: documentation, one measurement script, the SDK dependency, the manifest. No gameplay or UI code changes.

## Requirements (EARS)

R1. WHEN the repo is opened for the OpenGame jam, THE SYSTEM SHALL provide `docs/ARCHITECTURE.md` stating engine and version, entry page, build command, output folder, asset pipeline, input handling, save system, audio system, network calls and third-party SDKs.

R2. THE SYSTEM SHALL list in `docs/ARCHITECTURE.md` every external network call and every dependency with its license.

R3. THE SYSTEM SHALL provide `docs/PERF_BASELINE.md` recording load time, build size, and average and 1%-low FPS, and SHALL state which of those numbers come from software rendering and so do not represent a mid-range laptop.

R4. IF a measurement cannot be taken in the available environment, THEN THE SYSTEM SHALL record it as not measured, with the reason, instead of estimating it.

R5. THE SYSTEM SHALL provide `docs/GAME_DESIGN_SNAPSHOT.md` covering core loop, controls, win/lose, enemies and obstacles, progression, mission types and economy, with values taken from the code and file references.

R6. THE SYSTEM SHALL record in `docs/GAME_DESIGN_SNAPSHOT.md` the run-end stats that exist, as input to SPEC 3 leaderboard columns.

R7. THE SYSTEM SHALL contain an `opengame.json` created by `opengame init` that passes `opengame check . --build`.

R8. WHEN `opengame check . --build` returns findings, THE SYSTEM SHALL log each in `docs/OG_FINDINGS.md` with its fault, certainty, action and status, and SHALL NOT change working code for a `fault: platform` finding.

R9. THE SYSTEM SHALL depend on `@opengamehq/sdk`, and `og.init()` SHALL resolve under `opengame dev` in guest and signed-in dev modes.

R10. THE SYSTEM SHALL NOT change game behaviour in this spec.
