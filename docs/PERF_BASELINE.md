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
