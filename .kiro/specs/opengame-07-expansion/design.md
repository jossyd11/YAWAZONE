# SPEC 7: Expansion (design)

## What the game already has (so it is extended, not rebuilt)
Hit-stop, screen shake (`shakeAmt`) that is off under the OS reduced-motion setting, a lightning-flash reduction toggle, 7 daily modifiers, contracts (hunt, defend, survive), 6 power-ups, Flow, Time Debt, tiers 0 to 4, a boss (MARU), a fixed toast tutorial hint at run start, procedural audio with a mute toggle but no volume control, and `chagy.*` keys for individual settings. Missing: volume control, key rebinding, a credits screen, a real tutorial, a versioned save, a normal-run win condition, run missions, upgrades, meta progression, a persistent mission board.

## Slice A design

### Profile (`src/core/profile/profile.ts`, pure)
One JSON object under `chagy.profile`:
```
{ v: 1, volume: { master, music, sfx }, shake: boolean | null, keys: { <action>: <KeyboardEvent.code> }, tutorialDone: boolean }
```
`parseProfile(raw)` never throws: bad JSON, a wrong shape, or an unknown version gives defaults; known fields are kept and clamped (volume 0 to 1, shake boolean or null meaning "follow the OS"); `keys` entries are checked against the allowed key set and a valid, collision-free map is rebuilt. A `MIGRATIONS` table is ready for v2 (slice C adds `progress`). It never contains the OG recipe. The existing `chagy.*` single-key settings stay as they are (no behaviour change to them).

### Keymap (`src/core/input/keymap.ts`, pure)
Actions and their default codes (W/A/S/D, Space, F, X, C, Z, V, E, G, R, Q, B, N, P). A `Keymap` holds `physical code → logical code`. The game keeps reading the default (logical) codes everywhere, so none of its ~40 call sites change. `Input` translates a pressed key through the map at the one place keys enter (`keydown`, `keyup`). Rebinding swaps (A4), a key bound to nothing is dead, and a code that no action uses passes through unchanged (arrows, digits, Escape, comma, period, Shift). Allowed keys: `KeyA..KeyZ` and `Space`.

### Audio levels
`AudioEngine` gets `setLevels({master, music, sfx})`. The master target becomes `masterTarget(muted, hostMuted) * levels.master`, music and effects scale their own buses. The mute toggle and the host mute keep working.

### Shake
A multiplier on `shakeAmt` where the camera reads it. Setting `null` follows the OS reduced-motion preference.

### Settings screen (`#settings-overlay`, `src/ui/SettingsUi.ts`)
Opened from the title and the pause menu like the other overlays. Contents: three volume sliders, a shake toggle, the controls list with Rebind and Reset, Replay tutorial, Credits. Escape closes. Keys stop at the overlay while it is open (as the Music screen does), except while capturing a rebind, where the next key is taken and Escape cancels.

### Credits (`#credits-overlay`)
Static, accurate content drawn from `docs/ASSETS.md` and the dependency licences. It does not name tools the game does not use (the audio is procedural, so no audio vendor is credited).

### Tutorial (`src/core/tutorial/tutorial.ts` pure, `src/ui/TutorialUi.ts`)
A small state machine: steps are `move`, `weapon`, `fire`, `dash`, `debt`. Each step completes from a plain observation (the player moved, a weapon is equipped, shots increased, a dash happened, debt above 0) and then shows the next prompt. Prompts use the player's current key labels and mention the mouse. Skip is a button on the prompt and also ends it when the player presses the skip key. Finished or skipped is saved (`tutorialDone`). `Game.onFrame` gains a small read-only `probe` so the tutorial needs no more hooks in `Game.ts`.

## Verification
Unit and property tests for the profile, keymap, tutorial and audio-level maths. In a real browser: rebind dash to a letter and see it dash, the old key stop dashing, swap and reset, persistence across reload, volume reaching the audio graph, shake off, credits, the tutorial advancing from real actions and skipping, and the whole thing at 1024×640. The sandbox cannot hear audio, so volume is checked by reading the gain nodes.

## Not in slice A
Gameplay, scoring and the leaderboard do not change. Slices B to D are listed in the requirements.
