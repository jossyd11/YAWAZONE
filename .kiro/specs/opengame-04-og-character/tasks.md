# SPEC 4: Characters (tasks)

Each task ends with `bash /projects/sandbox/.og-cli/verify.sh`.

- [x] 1. `src/core/og/companionFollow.ts` and property tests (R9, R11).
- [x] 2. `og.ts` avatar wrappers and tests; keep the isolation test green (R1, R6).
- [x] 3. Copy and restyle the SDK example model, with type shims (R3, R4, R5, R8).
- [x] 4. `OgCompanion` and the `Game.onFrame` hook (R3, R7, R9, R11).
- [x] 5. Wire `main.ts`; `OgToggle` and the title and pause buttons (R5, R6, R10).
- [x] 6. `OgPortrait`: HUD, results, own leaderboard row (R1, R2).
- [x] 7. Browser verification: guest, signed-in, offline, motion, unknown part, nothing stored; screenshots (R1 to R11).
- [x] 8. Docs, findings, size, PR.

## Verified in a real browser (headless Chromium, software GL)
- **Guest:** no companion, no OG buttons, no portrait request, and the 46.9 kB model chunk is never requested. A mid-game sign-in (`requestSignIn`) brings the companion in without a reload.
- **Signed in (`?og-dev-player=signed-in`):** the model chunk loads after the main script, the companion stands 1.92 m from CHAGY (the set spot), is 1.55 m tall, appears only in a run, stays through pause, and is hidden when toggled off. The HUD portrait loaded from opengame.io (64 px). With the portrait request blocked, the HUD and results images are hidden, no `src` is left, and the companion still builds.
- **Colours unchanged:** for the pale, black and tangerine recipes the head's painted colour equals the head hex the SDK parsed (`#F4F3EF`, `#1E1E1E`, `#FF7A2F`); chosen garment colours (`#0054FF`) come through; follows-the-head garments are the head colour darkened as the spec says.
- **Unknown parts:** an unknown head shape and an unknown outfit both build with no errors and the spec's defaults. A malformed outfit gives the head on the default body.
- **Motion (160 frames, dt 0.05):** legs are a clean sine, opposite each other, with the arms against the same-side leg. Heading change per frame never exceeds the turn limit. Speed change per frame stays inside the acceleration limits. Every non-limb child of the model has the identical local matrix walking and standing, so the torso never bends (no pinched waist).
- **Memory:** 12 model rebuilds across three recipes left geometries at 249 (was 270) and textures at 42 (was 45): no growth.
- **Nothing stored:** local storage holds only `chagy.og`; session storage, IndexedDB and caches are empty; nothing contains a recipe fragment.

## Found by measuring, fixed
- Leg swing changed about 1 rad per frame (stride length 1.25 m gave about 10 steps a second). Stride is now 3 m per cycle: the biggest per-frame change halved and the gait is a clean sine.
- The heading snapped 43 degrees in one frame at the start of a walk. Turn rate is now capped at 7 rad/s.
- The snap path stored an unwrapped heading (a property test found it).

## Not verified here
- Real accounts and real OGs (only the mock's one recipe, plus recipes fed in directly). Hosted portraits.
- Frame rate cost of the companion on a real GPU. The sandbox renders in software.
- The "skin" half of the brief (CHAGY's body replaced by the OG) is not built; see design.
