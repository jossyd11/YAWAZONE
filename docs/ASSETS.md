# Asset provenance

This file records third-party and pre-existing assets used by Chronicle of CHAGY, along with original project work. Keep it current whenever assets are added, removed or replaced.

## Pre-existing or externally sourced assets

| Item | Source / notes | Use |
|---|---|---|
| CHAGY 3D model | Generated with Meshy AI | Player character and Echo Shadow |
| Story bible, “YAWA ZONE: The Chronicle of CHAGY” | Existing project lore | Story and player-facing text |
| Xand3dmachine (Sandflow-ai/sand3d fork) | External effect code; verify licence compatibility before reuse | Not integrated; weapon materialization currently uses an original dissolve shader |
| CHAGY character and brand | Project-owner brand | Protagonist |
| Squirrel 3D model | Retrieved from IPFS via Pinata; verify and document rights before redistribution | Ally character |
| PAKO 3D model | Supplied by the project owner; source and rights should be confirmed before redistribution | Ally character |

## Original project work and dependencies

Game logic, procedural environment and character elements, effects, and audio are implemented in the project. Third-party dependencies and bundled fonts retain their respective licences; see their package and licence files. The project is distributed under the MIT License, subject to the licences and rights of included third-party materials.

## Asset maintenance

- Record the source, permitted use and licence for each external model, texture, font, sound or code dependency.
- Do not redistribute an asset until its source and rights are clear.
- Check the applicable licence before integrating external code or assets.

## Code copied from the OpenGame SDK

| Item | Source | Licence | Use |
|---|---|---|---|
| `src/render/og/ogModel.js`, `src/render/og/ogSpec.js` | `@opengamehq/sdk` 0.5.1, `examples/avatar-threejs` | Apache-2.0 | Draws the player's OG (the OpenGame character) as a 3D companion. Copied as the OpenGame guide "Draw the player's OG" invites. Changes are marked `YAWAZONE:` in `ogModel.js`. The OG's design belongs to OpenGame and each player's OG is theirs. |
