# Chronicle of CHAGY

> *Time is not a tool. It is a debt.*

A 3D browser action game about CHAGY, a mad scientist whose experiments with time have brought a robot apocalypse. Weapons and dashes add to his Time Debt; fighting well can earn an Echo Shadow that repeats his moves half a second later.

## How to play

Clear five waves. Wave 5 is the boss, **MARU**.

| Input | Action |
|---|---|
| `W` `A` `S` `D` | Move |
| Mouse | Aim |
| Hold left mouse | Fire |
| `1` to `7` | Materialize a weapon; later weapons unlock as you clear tiers |
| Hold right mouse | Scope the Horizon Rail sniper (`7`) |
| `Space` | Dash |
| `F` | Melee swing |
| `X` | Quick punch |
| `C` | Tap to jump; hold to levitate |
| `Z` | Boost-hop |
| `V` (hold, release) | Charge and fire the visor beam |
| `G` (hold) | Unbind a Rift Cage |
| `E` | Enter or leave a vehicle |
| `B` | Swap camera shoulders |
| `Esc` / `P` | Pause |

On phones and tablets, play in landscape; touch controls appear automatically.

## Game features

- Time Debt changes the world and combat as it rises; reaching its limit triggers Temporal Backlash.
- Power-ups include Echo Shadow, Time Dilation, Overclock, Aegis, Slipstream and Chrono Nova.
- Explore the savanna, mountains, Mesa, stream and waterfall; fight on foot or ride vehicles.
- Free allies from Rift Cages and fight through five waves, ending with MARU.
- A local Daily Challenge and score-sharing features are available in the game. Scores are client-side and unverified.

## Run locally

```bash
npm install
npm run dev
npm test
npm run build
npm run preview
```

The game requires a browser with WebGL 2. On desktop, use a mouse and keyboard; on mobile, use touch controls in landscape.

## Project structure

- `src/core` — game logic and rules
- `src/game` — game loop, enemy AI, input and story text
- `src/render` — rendering, effects, terrain and models
- `src/audio` — procedural Web Audio
- `src/ui` — HUD and interface
- `tests` — unit and property-based tests
- `.kiro` — project steering, specifications and hooks
- `docs` — project status, story and asset documentation

## Play

Live version: https://chronicleofchagy.netlify.app/

## Assets and license

See [`docs/ASSETS.md`](docs/ASSETS.md) for asset provenance. This project is licensed under the MIT License; see [`LICENSE`](LICENSE).
