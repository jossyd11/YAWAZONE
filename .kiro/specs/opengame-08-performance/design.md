# SPEC 8: Performance and resilience (design)

## Measuring honestly
No GPU here, so frame rate is not measured. Everything below that can be measured exactly is: bytes, draw calls, geometry and texture counts, heap, and time to playable over a throttled link. Scripts: `perf-baseline.cjs` (load, bytes, draw calls per tier), `soak.cjs` (long run), `leak-hunt.cjs` (which action leaves GPU objects behind), `verify-resilience.cjs` (modes, caps, context loss, visibility, resize, pixel ratio, fullscreen), `verify-loading.cjs` (bar and deferred assets).

## Loading (P2, P3)
- `core/perf/loadProgress.ts` sums the bytes of the files the title waits for. Loaders (`chagy.ts`, `loadAlly.ts`, `worldGlb.ts`) report `onProgress` to it. The fraction never decreases. `core/perf/loadBar.ts` maps it to 0 to 85%, 90% while the world builds, and 100% when the title is playable. The bar and the "Rewinding the lab… N%" text in `index.html` and `main.ts` show it.
- Only CHAGY (3.8 MB) and the first enemy meshes are awaited. The squirrel and PAKO models (2.2 MB) are fetched after the title is playable (`Game.startBackgroundLoads`, called after the first paint and after `ogService.ready()`). Until a model arrives the procedural stand-in is used. The caged squirrel on the title is rebuilt from the real model when it lands (`refreshTitleSquirrel`).

## Graphics modes and caps (P5, P6)
- `core/perf/qualityMode.ts`: Auto, High, Medium, Low. Auto starts on the device default and steps down (never up, never saved) when a 5 s window averages under 40 fps, after a 2 s settling time, at most 3 times. A chosen tier is never changed by the game. Data saver is still low.
- `QUALITY_TIERS[tier].caps`: `particles` (ring size in `Fx`), `decals` (ring size in `Decals`), `bullets` (live shots, oldest dropped) and `drawCalls` (a budget checked by the probe). The idle bullet pool is capped at 96 meshes.
- `core/threat.ts`: `ENEMY_CEILING` 40 for patrols, camps and gunship drones, whatever asks for more.

## Resilience (P7 to P9)
- Context loss: `Game` listens on the canvas from construction. On loss it pauses the run (any phase that is playing), skips drawing and stepping while `isContextLost()`, and the shell shows its notice. On restore it rebuilds the render targets (`gr.setQuality`), and from the second loss in a visit it steps the tier down (`tierAfterLoss`).
- Visibility: unchanged (already correct): a hidden tab pauses the run and `frame` returns before stepping or drawing.
- Resize: `scheduleResize` coalesces `resize`, `orientationchange`, `fullscreenchange` and pixel-ratio changes into at most one resize per frame; `GameRenderer.resize` does nothing when the size and ratio are unchanged; `refreshPixelRatio` re-reads the device ratio.

## Allocation (P10, P11)
- Found by the soak and `leak-hunt`: pizza slices and rift-cage meshes were removed from the scene without disposing their geometry and materials (about 8 geometries a run). `render/disposeTree.ts` now frees them. Lookup tables keyed by enemy (`ramCd`, `squirrelStrikeCd`, `taunted`) no longer keep dead enemies alive: entries go in `retire`.
- `scripts/soak.cjs` steps 30 minutes of game time at 60 steps a second with synthetic input, restarts runs, and draws a frame every 10 game seconds so uploads happen. It tracks every geometry three.js uploads and reports any that left the scene without being disposed (orphans). It has a self-test that leaks one on purpose and expects to see it.
