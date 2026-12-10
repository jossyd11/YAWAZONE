# SPEC 4: Characters (design)

## Companion, not skin
The brief says "selectable playable skin / companion". CHAGY is a bone-driven GLB (`src/render/chagy.ts`, `Character`) with riding poses, weapon-hand mounting, visor laser on the head bone and clones for the Echo Shadow and ghost. Swapping his body for an OG would mean re-implementing every one of those on a different skeleton inside a 5,700-line `Game.ts`. That is a large, risky change to working code for little extra value. So this spec ships the **companion** half. A skin swap is left as a possible later step and needs your call.

## Pieces
| File | Role |
|---|---|
| `src/platform/og.ts` | The only SDK import. Adds `watchPlayerAvatar(listener)` (wraps `watchAvatar`) and `ogPortraitUrl(avatar, size)` (wraps `portraitUrl`, dark theme, size rounded to 64/128/256/512). The avatar is held only inside the listener's callers, in memory. |
| `src/render/og/ogSpec.js` and `ogModel.js` | Copied from the SDK's `examples/avatar-threejs` (Apache-2.0, notice kept), as that guide invites. `ogModel.js` is restyled: shoes hang under the legs so the stride works, the limbs are exposed as `userData.rig`, meshes cast shadows, and a cyan ring marks it as CHAGY's. Colours, head and outfit data are untouched. Loaded by dynamic `import()` only when an OG exists. |
| `src/render/og/OgCompanion.ts` | Owns the model: build on `setAvatar`, dispose on change, follow and animate in `update`. |
| `src/core/og/companionFollow.ts` | Pure follow and gait maths (no three, no DOM), property-tested. |
| `src/ui/OgPortrait.ts` | Sets the `<img>` for the HUD, results and the player's leaderboard row. Hides on error. |
| `src/ui/OgToggle.ts` | "YOUR OG: ON/OFF" on the title and pause menus. Saves only the boolean (`chagy.og`). |

## Game hook (one)
`Game.onFrame` is called once per rendered frame, just before `liftToGround`, with `{ dt, active, x, z, heading, speed }`, where `active` means a run is in play, CHAGY is alive and on foot. `liftToGround` already adds terrain height to every direct child of the scene, so the companion is grounded without extra code. Nothing else in `Game.ts` changes.

## Behaviour
- **Follow:** a spring toward a point 1.7 m behind and to the left of CHAGY's heading. Speed is capped (a little above CHAGY's sprint). If it falls more than 18 m behind, it snaps next to him. It faces the way it moves, and turns to CHAGY's heading when it stops.
- **Gait:** limb swing and a small body bob follow the speed it is actually moving at, not CHAGY's. At rest, a slow idle bob. No torso bending, so the waist cannot pinch.
- **Size:** 1.55 m tall (CHAGY is 1.95 m), so the big head reads as a small companion. The figure keeps the spec's proportions because it is scaled by one factor.
- **Light:** `MeshStandardMaterial` under the scene's lights and shadows. No extra lights.
- **Loading:** `import('./ogModel.js')` on the first `setAvatar` with a non-null avatar. A failed import is caught and the companion simply stays off.
- **Privacy:** the recipe is never written anywhere. The portrait URL contains the look (it is the public portrait address and names nobody) and exists only in the `<img>` element. The service worker does not cache cross-origin requests.
- **Unknown parts:** the copied model falls back to the spec's defaults for an unknown head shape, colour, body, legs or shoes. Garments and accessories it does not draw are skipped.

## Verification plan
Vitest for the pure maths and the `og.ts` wrappers (with `readAvatar` on real recipes). Real browser (`?og-dev-player=signed-in`, guest, offline) for the rest: the companion appears, follows, animates, can be toggled, disposes, stores nothing, the portrait shows and hides on error. Screenshots standing and moving, a pale, a dark and a patterned head, an unknown part.

## Risks
- Portraits come from `opengame.io`, which only runtime contract 2027-03 or later may reach. New uploads get it. If it fails the portrait is hidden.
- The OG is only available hosted or under the local mock's one recipe. Other recipes are tested by feeding `readAvatar` directly.
- Hosted behaviour (real accounts, real portraits) is not testable here.
