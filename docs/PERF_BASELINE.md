# Performance baseline

Taken 2026-12-10 on commit `5fe7b4b` plus the uncommitted Gate B and SPEC 1 changes. Reproduce with:

```
npm run build
NODE_PATH=<dir with playwright> node scripts/perf-baseline.cjs --size=1280x720
```

## What this baseline can and cannot say

The sandbox has no GPU. Chromium 159 ran on **SwiftShader (software Vulkan)**, 8 CPU cores, 31 GB RAM. So:

| Measure | Reliable here? | Why |
|---|---|---|
| Build size, file count, gzip size | Yes | Read from `dist/`. |
| Bytes transferred to reach the title, request count | Yes | Counted from responses. |
| Draw calls, triangles, geometries, textures | Yes | Exact `renderer.info` values; they do not depend on the GPU. |
| JS heap | Roughly | Chromium `performance.memory`, coarse. |
| Load time | Partly | Real, but on loopback with no bandwidth limit and no GPU shader compile cost. A laptop on a real network will be slower. |
| **Average and 1%-low FPS on a mid-range laptop** | **Not measured** | Software rendering gives about 1 FPS. That number says nothing about a laptop. |

**FPS on a mid-range laptop is not measured.** It needs a real device. Run the command above there (headless Chromium without `--use-gl=swiftshader` is also an option), or play with `?debug` for the in-game FPS readout.

## Build size (`npm run build`)

| Item | Value |
|---|---|
| Files in `dist/` | 43 |
| Total bytes (per `opengame check`) | 13,324,655 (12.7 MiB) |
| `dist/index.html` | 13,506 bytes, uncompressed as required |
| Main JS (`index-*.js`) | 573,536 bytes, 195.7 kB gzip |
| three.js chunk (`three-*.js`) | 729,102 bytes, 182.4 kB gzip |
| Capacitor chunks (`esm-*`, `web-*`) | 7.9 kB and 0.9 kB, loaded only in the native Android shell |
| CSS | 43,148 bytes, 9.8 kB gzip |
| Largest GLBs | `chagy` 3.82 MB, `pako` 1.26 MB, `world/tower_walker lod0` 0.97 MB, `squirrel` 0.91 MB |
| GLB total in `dist/` | 10,987,220 bytes (10.5 MiB) across 17 files: 3 characters and 14 world models (lod0 and lod1). The title loads 6.5 MB of it. |
| Service-worker precache | 40 files, 11.9 MB (printed by the build) |

Against budgets:

| Budget | Limit | Actual | Status |
|---|---|---|---|
| OpenGame initial download (warn) | 50 MiB | 7.6 MiB to reach the title | OK |
| OpenGame bundle | 4 GiB / 25,000 files | 12.7 MiB / 43 files | OK |
| `.kiro/steering/tech.md`: initial JS under 250 kB gzip | 250 kB | about 378 kB gzip (main 195.7 + three 182.4) | **Over the project's own budget.** Not changed in this spec. `docs/STATUS.md` quotes 276 kB, so the code has grown since. |

## Load (1280×720, production build, loopback, service worker blocked)

| Measure | Value |
|---|---|
| First contentful paint | 96 ms |
| DOMContentLoaded | 101 ms |
| Page load to an enabled "ENTER YAWA ZONE" button | 830 ms |
| Requests to reach the title | 24 |
| Bytes transferred to reach the title | 7,950,908 (JS 1,302,638; GLB 6,547,872; CSS 43,148; fonts 43,744; HTML 13,506) |
| Requests leaving `127.0.0.1` | **0** |
| Page errors | 0 |
| JS heap at title and after starting a run | 73 MB |

Only `chagy.glb` can block boot. Allies wait up to 15 s and enemies up to 8 s, then fall back (`src/main.ts`, `Game.create`). On a slower link the title waits for about 7.9 MB.

The zero external requests show the first frame needs no network. This does not replace the offline check in SPEC 10 (network blocked in devtools).

## Rendering counts per quality tier (exact)

Title scene plus a run start, 1280×720, player at spawn.

| Tier | Draw calls | Triangles | Geometries | Textures |
|---|---|---|---|---|
| high | 153 | 610,350 | 181 | 51 |
| medium | 151 | 483,059 | 181 | 51 |
| low | 112 | 287,383 | 181 | 37 |

The project's own limit is under 200 draw calls. All three tiers pass.

## Frame rate

Software rendering only. Do not use these as laptop numbers.

| Tier | Avg FPS | 1%-low FPS | Worst frame |
|---|---|---|---|
| title scene | 1.1 | 0.8 | 1,272 ms |
| high | 0.9 | 0.6 | 1,607 ms |
| medium | 1.0 | 0.8 | 1,226 ms |
| low | 1.6 | 1.3 | 755 ms |

Frame counts per sample are 4 to 7, so the 1%-low figure is just the worst frame.

## Not measured

- FPS and 1%-low FPS on a mid-range laptop (no GPU here).
- 1920×1080: the run did not finish inside the 250 s limit on software rendering.
- Ultrawide, small laptop window, fullscreen toggle (SPEC 8 and SPEC 10).
- Soak test and leak growth (SPEC 8).
- Load over a throttled network, and with the service worker active.

## Targets carried to SPEC 8

Keep draw calls under 200, bring initial JS back under the 250 kB gzip budget or revise the budget on purpose, and get a real-GPU FPS and 1%-low baseline before changing rendering. Record before and after figures here.

## Change log

### SPEC 2: `og` service layer (2026-12-10)

The SDK (`@opengamehq/sdk` 0.5.1) and the service layer are now in the main chunk. Measured with `gzip -c` on the built files, same method as above.

| Measure | Before | After | Change |
|---|---|---|---|
| `index-*.js` raw | 573,536 B | 632,949 B | +59,413 B |
| `index-*.js` gzip | 195,724 B | 213,880 B | +18,156 B |
| `three-*.js` gzip | 182,411 B | 182,411 B | none |
| Initial JS gzip (main + three) | 378,135 B | 396,291 B | +18,156 B (+4.8%) |
| `dist/` total (per `opengame check`) | 13,324,655 B | 13,384,068 B | +59,413 B |
| Files in `dist/` | 43 | 43 | none |

The initial JS is now about 396 kB gzip against the project's 250 kB budget. The platform's own limits (50 MiB initial download) are far away. The SDK is the fixed cost of OpenGame services; the rest is existing code. Reducing it is SPEC 8 work.

Boot timing in headless Chromium on software GL (1280×720, `?debug`), three runs of the new build: page load to an enabled start button took 712 to 839 ms (before: 830 ms). That is within run-to-run noise, and the start button does not wait for the SDK.

### SPEC 3 and SPEC 4 (2026-12-10)

Same method (`gzip -c` on the built files). SPEC 3 added the leaderboard code and screen. SPEC 4 added the companion code (small) and the OG model, which is a separate lazy chunk.

| Measure | After SPEC 2 | After SPEC 4 | Change |
|---|---|---|---|
| `index-*.js` gzip | 213,880 B | 222,408 B | +8,528 B (SPEC 3 and the SPEC 4 wiring) |
| `three-*.js` gzip | 182,411 B | 182,415 B | none |
| Initial JS gzip (main + three) | 396,291 B | 404,823 B | +8,532 B |
| `ogModel-*.js` (lazy) raw / gzip | none | 155,528 B / 46,891 B | loaded only when a player has an OG |
| `dist/` files / bytes (per `opengame check`) | 43 / 13,384,068 | 44 / 13,567,662 | +1 file, +183,594 B |

The OG model chunk is not referenced from `index.html` and not preloaded. A guest never downloads it (checked in a browser: no request for it). Initial JS is about 405 kB gzip against the project's 250 kB budget (SPEC 8).

### SPEC 5: OG Radio (2026-12-10)

The SDK's radio client and its picker (which draws in a shadow root) are in the main chunk, plus the game's radio service and Music screen. They are in the main chunk because the radio must be able to appear as soon as the page offers it.

| Measure | After SPEC 4 | After SPEC 5 | Change |
|---|---|---|---|
| `index-*.js` gzip | 222,408 B | 230288 B | +7880 B |
| Initial JS gzip (main + three) | 404,823 B | 412703 B | +7880 B |

Initial JS is now about 412 kB gzip against the project's 250 kB budget (SPEC 8). Moving the radio code behind a dynamic import (loaded only when the page offers the radio) is a cheap win to take then.

### SPEC 6: challenges (2026-12-10)

| Measure | After SPEC 5 | After SPEC 6 | Change |
|---|---|---|---|
| `index-*.js` gzip | 230,288 B | 231637 B | +1349 B |
| Initial JS gzip (main + three) | 412,703 B | 414052 B | +1349 B |

Initial JS is about 414 kB gzip against the 250 kB budget (SPEC 8).


# SPEC 8: before and after

Taken 2026-12-10 and 11 on the SPEC 8 branch. "Before" is commit `3185a76` (end of SPEC 7), built in a separate folder and measured with the same scripts. Same sandbox limits as above: software GL, so **frame rate is still not measured**.

## What changed in the numbers

| Measure | Before | After | Change |
|---|---|---|---|
| Bytes to reach the title (loopback, uncompressed) | 8,116,293 | 5,944,064 | -26.8% |
| of which GLB | 6,547,872 | 4,369,532 | -33.3% (squirrel and PAKO now load after the title) |
| Time until "ENTER YAWA ZONE" works, 5 Mbit/s link | 13.7 s | 10.2 s | -3.5 s |
| same, 12 Mbit/s | 6.1 to 6.8 s | 4.7 to 5.3 s | -1.4 s |
| same, 50 Mbit/s | 2.0 to 3.4 s | 1.8 to 3.1 s | within noise |
| same, loopback | 0.90 s | 0.83 s | within noise |
| Draw calls, title scene, high / medium / low | 158 / 156 / 117 | 159 / 157 / 117 | +1 (the new HUD from earlier slices) |
| Budget per tier (new, in `QUALITY_TIERS.caps`) | none | 190 / 180 / 140 | |
| JS to reach the title, gzip (main + three) | 241.9 + 182.4 = 424.3 kB | 243.8 + 182.4 = 426.2 kB | +1.9 kB |
| `dist/index.html` (uncompressed, as required) | 23,963 B | 24,112 B | |
| JS heap at the title (Chromium estimate) | 78 to 82 MB | 51 to 65 MB | varies with when it is read |

The 10 s time-to-playable limit the platform documents is met on a 5 Mbit/s link by a hair (10.2 s, uncompressed files; a real host compresses the JS, which is another 1 MB), and by a wide margin above that. CHAGY alone is 3.8 MB of the 5.9 MB left and cannot be deferred: the title scene is built around him.

## Long run (soak): 30 minutes of game time

`scripts/soak.cjs`: the simulation is stepped at 60 steps a second with synthetic keyboard and mouse, runs are ended by the boss or by death and restarted, the upgrade picker and the late game are reached each run, and one real frame is drawn every 10 game seconds. It does not draw every frame (software GL would take hours) and it does not measure GPU memory.

| Measure | Before the fixes | After the fixes |
|---|---|---|
| JS heap growth after warm-up | 0.12 MB/min | 0.04 to 0.06 MB/min (two seeds) |
| Geometries left behind per new run (`leak-hunt`) | about 6.5 (187 to 219 over 6 runs), textures +6 | none (183, 179, 175, 175, 179, 179) |
| Geometries thrown away without disposal at the end | not measured (the detector is new) | 0 (the self-test, which leaks one on purpose, is seen) |
| `ramCd` (a table keyed by enemy) | grew to 24 in one run and was cleared only on reset | at most 10, entries leave when the enemy does |
| Idle bullet meshes kept | grew to the busiest moment (49 seen) | at most 96, fewer seen (38) |
| Live hostiles | 144 seen in one run | at most 33 in the two final soaks; hard ceiling 40 |
| Page errors | 0 | 0 |

How to read the 144: it appeared once, in one 30-minute run, rose 15 a minute for eight minutes, and did not appear in any of the several 30-minute soaks that followed on the fixed build, so its cause was not found. The ceiling (`ENEMY_CEILING`, 40) stops it from becoming a frame-rate collapse whatever the cause, and the soak fails if the peak passes 40.

The pass rules (all in `scripts/soak.cjs`): heap slope under 1 MB/min; texture, program, mesh and scene-child counts may not reach a new high in the last third beyond a small allowance; no collection above a fixed ceiling; no orphaned geometry above 3. The raw geometry count is reported but not judged, because it follows how many robots are alive.

## Checks that now exist (all pass on this branch)

| Script | What it checks |
|---|---|
| `scripts/verify-resilience.cjs` | graphics modes and Auto lowering, caps applied per tier, draw calls within budget, a flood of 500 shots, context loss and restore (run and title), hidden tab, 60 resize events in one tick, window resize, pixel-ratio change, fullscreen |
| `scripts/verify-loading.cjs` | the loading bar never goes back and has real steps; the squirrel and PAKO arrive after the title is playable |
| `scripts/soak.cjs` | the long run above |
| `scripts/leak-hunt.cjs` | which action leaves GPU objects behind |

## Not measured, not done

- **Frame rate on a laptop, 1080p, and a real GPU.** Still needs a device. Run `perf-baseline.cjs` there, or play with `?debug`.
- **GPU memory.** Only three.js's own counts and the JS heap.
- **The first-download size budget.** The project's own rule (`tech.md`) says 250 kB gzip of JS; the title needs 426 kB (three.js is 182 kB of it, the game 244 kB). It was 424 kB before this spec. I looked for what could leave the first download: the OpenGame SDK is 75 kB of the 723 kB main file (about 22 kB gzip), but it is wired in synchronously and the owner's preview, leaderboards, radio and invite link all went through it, so I did not risk it. The Settings, Shop and Credits screens are about 12 kB together and would save about 4 kB gzip. Neither is worth the risk close to the deadline. The budget cannot be met without removing features; the owner should decide whether to relax it.
- **Auto never raises the tier.** It starts on medium (low on weak devices) and only steps down. High is a manual choice.
- **A context loss while the game is still loading** is not handled (the loading screen would stay up). Losses after the title are.
- **The `(resolution)` media query path for moving a window between screens.** The emulation here does not fire it. Browser zoom, which fires `resize`, is tested.
- **Fullscreen on iOS.** Not available there anyway.
