# SPEC 2: SDK foundation, the `og` service layer (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 2 and principles 1 to 5. SDK: `@opengamehq/sdk` 0.5.1.

Scope: one module under `src/platform/` that is the only place the game talks to OpenGame, its wiring into boot, pause, audio and run start and end, and tests. Not in scope: leaderboards (SPEC 3), avatar (SPEC 4), radio (SPEC 5), invite flow UI (SPEC 6).

## Requirements (EARS)

R1. WHEN the game boots, THE SYSTEM SHALL draw the first frame and become interactive without waiting for `og.init()`, and SHALL run `og.init()` in the background.

R2. WHEN the first frame the player can control is ready, THE SYSTEM SHALL call `og.ready()` exactly once.

R3. IF `og.init()` fails, throws, or does not answer within 6 seconds, or the page is not OpenGame and there is no local mock, THEN THE SYSTEM SHALL run in offline mode: local best score only, default character, own music, and no OpenGame feature offered.

R4. WHEN `og.init()` answers after the offline timeout, THE SYSTEM SHALL leave offline mode and tell its listeners.

R5. THE SYSTEM SHALL expose the SDK's `capabilities` and a `has(capability)` check, and SHALL return `unavailable` results, without calling the SDK, for a feature the page does not offer.

R6. THE SYSTEM SHALL re-read the player whenever `og.player.onChange` fires, because a guest can sign in mid-game and the id can change.

R7. THE SYSTEM SHALL NOT hold, store or expose the player's avatar recipe in this layer.

R8. THE SYSTEM SHALL return every call as `{ ok: true, value }` or `{ ok: false, error, message }`, SHALL NOT throw to the game, and SHALL give `message` as a short plain sentence for every error code the SDK documents. THE SYSTEM SHALL NOT show a raw error code to the player.

R9. WHEN the OpenGame page mutes the game (`og.audio.onHostMute`), THE SYSTEM SHALL silence game audio without changing or saving the player's own sound setting, and SHALL restore the player's setting when the host unmutes.

R10. WHEN the OpenGame page pauses the game (`og.onPause`), THE SYSTEM SHALL pause a run in progress and SHALL NOT resume it automatically.

R11. THE SYSTEM SHALL record run start and run end through `og.track` with only the property keys the SDK allows, and SHALL NOT load or call any other usage-reporting or tracking service.

R12. IF an event call fails, THEN THE SYSTEM SHALL ignore the failure and keep playing.

R13. THE SYSTEM SHALL support the pretend players `guest`, `signed-in` and `no-handle` (`?og-dev-player=`) under `opengame dev`, and SHALL provide a script to start that harness.

R14. THE SYSTEM SHALL be unit-tested against a mocked SDK, covering R1 to R12.

R15. WHEN the game is built, THE SYSTEM SHALL pass `opengame check . --build` with no new finding and `scripts/forbidden-scan.mjs` with no hit.
