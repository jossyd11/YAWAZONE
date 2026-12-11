# SPEC 1: Discovery and baseline (design)

## Approach
Read the code rather than the docs for every claim, and cite `file:line`. Where a doc and the code disagree, the code wins and the doc gap is noted.

## Deliverables
| File | Source of truth |
|---|---|
| `docs/ARCHITECTURE.md` | `index.html`, `src/main.ts`, `vite.config.ts`, `scripts/`, `package-lock.json`, input/audio/save modules |
| `docs/PERF_BASELINE.md` | `scripts/perf-baseline.cjs` output (headless Chromium, SwiftShader), `dist/` sizes, `opengame check` |
| `docs/GAME_DESIGN_SNAPSHOT.md` | `src/game/*`, `src/core/*` constants |
| `scripts/perf-baseline.cjs` | Repeatable measurement. Serves `dist/`, never touches the network. |
| `opengame.json` | `opengame init . --title "YAWAZONE"`; other fields `auto` |
| `package.json` | adds `@opengamehq/sdk` only |

## Measurement method and limits
- The sandbox has no GPU. Chromium runs on SwiftShader, so FPS is about 1 and is useless as a laptop number. Draw calls, triangles, geometry and texture counts are exact. Load time and transfer sizes are real but taken on loopback with no bandwidth limit.
- A mid-range laptop FPS baseline needs a real device. The doc says so and gives the one command to run there (`node scripts/perf-baseline.cjs`).
- External requests are recorded by listening to every request that leaves `127.0.0.1`. An empty list supports, but does not prove, an offline first frame.

## SDK check
`opengame dev` under the default contract 2027-03 does not inject the SDK, so the game must import it. The game has no `og` code until SPEC 2. SPEC 1 therefore verifies the SDK with a throwaway page outside the repo (`/projects/sandbox/.og-cli/probe`), and verifies separately that the real game boots under `opengame dev` headers. Wiring `og` into the game is SPEC 2.

## Risks
- `docs/ASSETS.md` does not cover `src/assets/world/*.glb` and flags squirrel and PAKO model rights as unconfirmed. Listed in ARCHITECTURE.md for the owner. Not fixed here.
- Gate A evidence is weak (see `docs/DEV_HISTORY.md`). Not part of this spec.
