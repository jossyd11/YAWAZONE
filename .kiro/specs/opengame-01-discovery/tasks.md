# SPEC 1: Discovery and baseline (tasks)

- [x] 1. `opengame init .` and `opengame check . --build` (R7, R8). `opengame.json` exists and passes; not committed yet (awaiting the branch decision).
- [x] 2. Install `@opengamehq/sdk` 0.5.1 and confirm `og.init()` resolves under `opengame dev` (R9). Verified with a probe page: 1 to 2 ms, guest and signed-in modes. The real game also boots under `opengame dev`. Game code does not call `og` yet (SPEC 2).
- [x] 3. Add `scripts/perf-baseline.cjs` and run it at 1280×720 (R3, R4). 1920×1080 timed out on software rendering and is recorded as not measured.
- [x] 4. Write `docs/PERF_BASELINE.md` (R3, R4). Laptop FPS and 1%-low are recorded as not measured.
- [x] 5. Write `docs/GAME_DESIGN_SNAPSHOT.md` (R5, R6).
- [x] 6. Write `docs/ARCHITECTURE.md` (R1, R2).
- [x] 7. Update `docs/OG_FINDINGS.md` with the final check run (R8).
- [x] 8. Final verification (R7, R10): forbidden-scan clean, 481 tests pass, build succeeds, `opengame check . --build` exit 0.

## Open items carried out of this spec
- Real-GPU FPS and 1%-low baseline (needs a laptop; run `scripts/perf-baseline.cjs` there).
- Asset rights for `squirrel.glb`, `pako.glb` and `src/assets/world/*.glb` (owner).
- Initial JS is about 378 kB gzip against the 250 kB budget in `.kiro/steering/tech.md` (SPEC 8).
