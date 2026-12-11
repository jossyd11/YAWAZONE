# Architecture

Taken 2026-12-10 at commit `5fe7b4b` plus the uncommitted Gate B and SPEC 1 changes. File and line references are to that tree. "Not found" means a search of `src/`, `index.html` and `public/` returned nothing.

## Summary

| Item | Value |
|---|---|
| Engine | Three.js 0.187.0, plain WebGL (`WebGLRenderer`), no game framework |
| Language and tooling | TypeScript 5.9.3 (strict), Vite 8.4.0, Vitest 5.1.2, fast-check 4.11.0 |
| Node used here | 22.23.4 (`opengame` CLI 0.13.17) |
| Entry page | `index.html` (repo root). It holds the whole DOM and loads `/src/main.ts` as a module. |
| Build command | `npm run build` = `tsc --noEmit && vite build` |
| Output folder | `dist/` (`opengame.json`: `build.output = "dist"`) |
| Base path | `base: './'` (relative URLs) |
| Optional shell | Capacitor 9 Android app (`android/`), same `dist` inside an APK. Not part of the OpenGame build. |
| Tests | `npm test` runs 51 files, 481 tests (Vitest + fast-check). `src/core` is pure and tested without a DOM. |

## Source layout

```
src/main.ts        boot, loading overlay
src/game/          Game.ts (5,679 lines: loop and rules), enemies, input, platformShell, social/
src/core/          pure rules (no three, no DOM): threat, timeDebt, flow, combat, weapons, powerups,
                   missions, social/, rift/, squad/, allies/, terrain/, water/, fire/, offline/ ...
src/render/        GameRenderer (composer), stage, chagy rig, enemy and world GLB loaders, fx, light/
src/audio/         AudioEngine (procedural WebAudio), waterAudio
src/ui/            DOM HUD, TouchControls, DocPages (About, Terms, Privacy in an iframe), FpsMeter
src/assets/        chagy.glb, pako.glb, squirrel.glb, world/*.glb (14)
public/            404, about, terms, privacy, legal.css, manifest, icons, og.png
scripts/           build and check scripts, service-worker plugin, forbidden-scan, perf-baseline
```

`src/platform/` is the OpenGame layer (SPEC 2): `og.ts` (the only SDK import and the `ogService` singleton) and `ogService.ts` (the testable service, written against an SDK-shaped interface). `src/core/platform/ogMessages.ts` maps SDK error codes to plain sentences. `src/core/audio/masterGain.ts` holds the master-volume rule.

### OpenGame layer behaviour (SPEC 2)

- `main.ts` calls `ogService.start()` first thing in `boot()` and never awaits it. `ogService.ready()` is sent once, after the loading overlay is hidden and one paint has happened.
- Modes: `hosted` (on OpenGame), `local` (the `opengame dev` mock), `offline` (nothing offered, or init failed or took over 6 s). Offline means local best score, default character and the game's own music.
- Host mute drives `AudioEngine.setHostMuted`, separate from the saved `chagy.muted`. Host pause calls `Game.pauseForHost()`, which never resumes by itself.
- Run events: `run_start` and `run_end` go through `og.track` with allow-listed keys only, via `Game.onRunStart` and `Game.onRunEnd`.
- `?debug` exposes `window.__chagy.og` (the service) for checks.
- `npm run dev:og` serves a fresh build under `opengame dev` (needs the `opengame` CLI). Plain `npm run dev` has no SDK mock, so the game runs offline there.

## Boot sequence (`src/main.ts`)

1. `index.html` renders the full DOM first. `#btn-start` is disabled and reads "LOADING…" (`index.html:137`).
2. `boot()` (`main.ts:58-94`): create `DocPages`, probe WebGL (shows `#nowebgl` if none), then `await Game.create(...)`.
3. `Game.create` (`Game.ts:305-322`) loads in parallel: `chagy.glb` (required, no timeout), enemy GLBs (raced against 8 s), squirrel and PAKO (each up to 15 s after CHAGY). Allies and world models fall back to procedural stand-ins on failure. Only `chagy.glb` can hang or fail boot.
4. The Game constructor builds the world synchronously, shows the title attract scene and starts `requestAnimationFrame`.
5. `setReady()` enables the button ("ENTER YAWA ZONE"). Then `PlatformShell` binds, then the service worker registers after `window` `load`.

Nothing waits on a network service. Fonts are bundled (`@fontsource` CSS imports) and not awaited.

## Asset pipeline

- **GLBs:** found with `import.meta.glob(..., { query: '?url', eager: true })` (`src/render/worldGlb.ts:6`, `src/render/ally/allyModelConfig.ts`) and `?url` imports (`chagy.ts:4`). Bytes load lazily with `GLTFLoader`. World and ally loaders use `MeshoptDecoder` (inlined WASM, no fetch). `chagy.ts` uses a plain `GLTFLoader`.
- **Not used:** Draco, KTX2, separate textures. Textures are embedded in the GLBs.
- **LOD:** `*_lod0.glb` and `*_lod1.glb`. The tier decides which is preloaded (`modelLod`).
- **Budget script:** `scripts/check-assets.mjs` (glb 6 MB, images 2 MB, audio 3 MB, other 1 MB per file). It is not part of `npm run build`.
- **Offline cache:** `scripts/vite-sw-plugin.mjs` writes `dist/sw.js` at build time. Precache plan in `src/core/offline/cachePlan.ts`: html, js, css, glb, fonts, webmanifest, png, svg; excludes `sw.js`, `404.html`, `og.png`, maps. Registered only in production, not in the native shell, and not with `?nosw` (`src/game/serviceWorker.ts`). Whether a service worker can register inside the OpenGame frame has not been tested.
- **Chunks:** three.js in its own chunk (`vite.config.ts`).
- **Hosting files:** `netlify.toml`, `vercel.json`, `.github/workflows/netlify.yml` and `pages.yml` deploy the same `dist/`. They are unrelated to OpenGame and not changed here.

## Input (`src/game/input.ts`, `src/ui/TouchControls.ts`)

Keys are tracked by `e.code` on `window`. Mouse aim uses cursor position, with no pointer lock. Touch (twin sticks and buttons) turns on for coarse pointers, on the first touch or with `?touch`, and feeds the same `Input`. Window `blur` resets all held input and pauses.

**Not found:** gamepad, key rebinding, pointer lock. Full binding table: `docs/GAME_DESIGN_SNAPSHOT.md`.

Pause is Esc or P. The SDK docs warn that browsers use Esc to leave fullscreen, so SPEC 7 needs a pause path that does not depend on it. The only on-screen pause button in `index.html` is `#t-pause`, inside the touch controls (`index.html:126`).

## Save system

All in `localStorage`, every access in try/catch. There is no sessionStorage and no IndexedDB.

| Key | Content | Written by |
|---|---|---|
| `chagy.quality` | `low`, `medium`, `high` | settings button, FPS auto-downgrade |
| `chagy.datasaver` | `1` or `0` | settings |
| `chagy.muted` | `1` or `0` | sound toggle |
| `chagy.flash` | `reduced` or `full` | settings |
| `chagy.scenic` | `on` or `off` | settings |
| `chagy.best` | best raw score, clamped to 1e9 | end of every run |
| `chagy.social` | `{v:1, faction, best:{date:score}, played:[dates]}` (`socialProgress.ts`) | end of a Daily run |
| `chagy.flag.social` | feature flag, read only | nobody (no setter) |
| `chagy.save` | region progress (`saveGame.ts`) | **nothing**: `loadSave` and `writeSave` are used only by tests |

A save with an unknown version is discarded and reset. There is no migration code. SPEC 7 needs a versioned save with migration.

## Audio (`src/audio/AudioEngine.ts`)

Fully procedural WebAudio (oscillators, noise, filters). No audio files, nothing fetched. The `AudioContext` is created on the first gesture (`unlock()`), and again on resume after the tab is hidden. Master gain 0.7 (0 if muted), sfx 0.8 and music 0.5 into a compressor and a time-rift low-pass filter. There is a mute toggle and no volume control. `platformShell` suspends audio when the tab is hidden.

Host mute (`og.audio.onHostMute`) is handled since SPEC 2: `AudioEngine.setHostMuted` silences the master gain without touching the saved player setting.

## Rendering, resize, quality

- `WebGLRenderer` with MSAA 4x composer, ACES tone mapping, optional bloom (high and medium) and a custom "haunt" post pass.
- `GameRenderer.resize()` uses `window.innerWidth/innerHeight`, fires on `window` `resize` and `orientationchange`. Pixel ratio is read in `setQuality`, not on each resize. No `ResizeObserver`, no `fullscreenchange` handler.
- Quality tiers `high`, `medium`, `low` (`src/render/qualityConfig.ts`). Auto-detect never starts on `high`: weak devices start `low`, the rest `medium`. Data saver forces `low`. While playing, `watchFrameRate` steps down one tier if average frame time is above 34 ms, up to 3 checks, and never steps up.
- WebGL context loss: `PlatformShell` pauses, shows "RESTORING GRAPHICS…", and offers a reload after 6 s. The run stays paused after restore.
- The frame loop returns early while `document.hidden`, and the run pauses on `visibilitychange` and `blur`.

## Network calls and external URLs

**Runtime requests: none to any third party.** There is no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` or `sendBeacon` in `src/`, `index.html` or `public/`. Verified two ways: a source search, and `scripts/perf-baseline.cjs` recorded **0 requests that left the local server** while loading the title (`docs/PERF_BASELINE.md`).

What the page does request, all same-origin:

| Request | From |
|---|---|
| JS and CSS chunks, bundled woff2 fonts | Vite build |
| GLB models (17) | `GLTFLoader` |
| `manifest.webmanifest`, icons | `index.html:11-13` |
| `./sw.js` | `serviceWorker.ts`, production only |
| `about.html`, `terms.html`, `privacy.html` | iframe in `DocPages.ts`, on click |

External URLs that are present but never fetched:

| URL | Where | Note |
|---|---|---|
| `https://chronicleofchagy.netlify.app/` and `/og.png` | `index.html:21,22,29` (`og:url`, `og:image`, `twitter:image`) | Social-card metadata for the old Netlify site. Not a runtime call. Worth updating for the OpenGame page. |
| `https://threejs.org/`, `https://capacitorjs.com/` | `public/about.html:33-34` | Credit links. `opengame check` finding 1 and 2. |
| `CHAGY_LIVE_URL` | `capacitor.config.ts` | Build-time, Android only, off by default. |

Browser outputs: `navigator.share`, clipboard write and blob download from the share card (`src/game/social/shareFlow.ts`). Share links are built as `location.origin + location.pathname + ?c=CODE`. On OpenGame that would be the `*.opengame.gg` address, which the brief says never to share. SPEC 6 must replace it with `og.invite.link`.

## Third-party SDKs and OpenGame

- No ad, tracking, payment, sign-in or crypto SDK is bundled. `scripts/forbidden-scan.mjs` passes.
- `@opengamehq/sdk` 0.5.1 (Apache-2.0) is imported in exactly one file, `src/platform/og.ts` (SPEC 2). Everything else in the game uses `ogService`. A test (`tests/ogIsolation.test.ts`) fails if any other file under `src/` imports the SDK or touches the page global.
- Under `opengame dev` with the default contract 2027-03 the SDK is not injected, so the game must import it. Verified in SPEC 1: `og.init()` resolves in 1 to 2 ms in a probe page, with `dev-guest` by default and `dev-account` (handle `dev`, `avatar` capability) with `?og-dev-player=signed-in`. Capabilities offered locally: `identity`, `leaderboards`, the SDK's events capability (and `avatar` when signed in). No `radio`. The real game also boots under `opengame dev` (start button enabled, no page errors).

## Dependencies and licenses

Source: `package-lock.json` (176 packages).

**Shipped in the web build or the optional Android app (8):**

| Package | Version | License | Used for |
|---|---|---|---|
| three | 0.187.0 | MIT | Renderer |
| @fontsource/orbitron | 5.3.0 | OFL-1.1 | Font, bundled |
| @fontsource/rajdhani | 5.3.0 | OFL-1.1 | Font, bundled |
| @opengamehq/sdk | 0.5.1 | Apache-2.0 | OpenGame services (not yet imported) |
| @capacitor/core | 9.1.1 | MIT | Android shell only |
| @capacitor/app | 9.0.2 | MIT | Android back button only |
| @capacitor/android | 9.1.1 | MIT | Android shell only |
| tslib | 2.9.1 | 0BSD | Transitive |

**Dev only (168):** MIT 128, ISC 11, BlueOak-1.0.0 12, MPL-2.0 12 (all `lightningcss` platform builds, pulled in by Vite), Apache-2.0 6 (`typescript`, `@dimforge/rapier3d-compat`, `detect-libc`, `elementtree`, `expect-type`, `xcode`), Unlicense 2, BSD-3-Clause 1 (`source-map-js`). Totals across everything: MIT 128, Apache-2.0 7, OFL-1.1 2, ISC 11, BlueOak 12, Unlicense 2, MPL-2.0 12, BSD-3 1, 0BSD 1. None of these prevents browser distribution. The MPL-2.0 packages are build tools and do not ship in `dist/`.

The game code is MIT (`LICENSE`).

## Asset rights to resolve before publishing

`docs/ASSETS.md` is the provenance record, and it is incomplete:

- `chagy.glb`: "Generated with Meshy AI". Credit Meshy on the game page.
- `squirrel.glb`: "Retrieved from IPFS via Pinata; verify and document rights before redistribution". Rights unconfirmed.
- `pako.glb`: "Supplied by the project owner; source and rights should be confirmed". Unconfirmed.
- `src/assets/world/*.glb` (14 files: cottage, tower walker, brute, humanoid and tracker enemies, crab vehicle): **not listed in `ASSETS.md`.** They trace to `docs/asset_manifest.csv`, which covers the 18 incoming source files. Its `license` column reads "owner confirmed rights to use" for every GLB, which is the owner's statement and not a licence. Two files carry a Meshy generator tag (castle tower and pumpkin cottage, filenames stamped 2026-12-03). The crab vehicle filename is stamped 2026-12-04. The four enemy source models list the Blender glTF exporter as generator and have no stated origin.

The jam rules require licences that permit browser distribution and a credit list on the game page (SPEC 10). These are owner decisions, so I have not changed any asset or doc here.

## Known gaps relevant to later specs

| Gap | Spec |
|---|---|
| ~~No `og` layer, no host pause or mute handling~~ done in SPEC 2. Radio and its mute offer are SPEC 5. | 5 |
| Normal runs have no leaderboard-ready summary and no clear end | 3, 7 |
| No gamepad, rebinding or volume control | 7 |
| Save has no migration | 7 |
| `fullscreenchange` and DPR change on resize not handled | 8 |
| Initial JS about 378 kB gzip against a 250 kB project budget | 8 |
| `index.html` social-card URLs point at the old Netlify site | 10 |

## The player's OG (SPEC 4)

- **Source:** `og.ts` wraps the SDK's `watchAvatar` and `portraitUrl` (`watchPlayerAvatar`, `ogPortraitUrl`). Nothing else reads the avatar (a test checks it). The avatar is held in memory only.
- **Portrait (2D):** `src/ui/OgPortrait.ts` fills `#og-hud` (HUD, next to the vitals) and `#og-end` (results screen, top left of the panel), and the player's own row on the Leaderboards screen. Pixel art at 64 px, shown at 64 px. The image comes from `https://opengame.io`. If it fails to load it is hidden. SDK 0.5.1 asks for `v=1`; the API redirects that to `v=2`.
- **Companion (3D):** `src/render/og/OgCompanion.ts` follows CHAGY. It is visual only (no collision, damage or score effect) and is added to the scene as a plain child, so the game's `liftToGround` puts it on the terrain. `Game.onFrame` is the only hook into `Game.ts`. Follow and gait maths are pure (`src/core/og/companionFollow.ts`): a spring to a spot 1.7 m behind and 0.9 m left of CHAGY's walking direction, speed and turn rate capped, a snap beside him if it falls 18 m behind, a stride of 3 m per cycle.
- **Model:** `src/render/og/ogModel.js` and `ogSpec.js` are copied from the SDK example (Apache-2.0, as the OG guide invites), with marked changes only: shoes hang under the legs, limb groups are exposed, meshes cast shadows. Loaded by dynamic `import()` the first time an OG arrives (46.9 kB gzip lazy chunk). Lit by the scene's own lights, so its colours shift with the time of day (a white head reads teal at dusk). A cyan ring is the team marker.
- **Not a skin:** CHAGY's body is a bone-driven GLB with riding poses, weapon-hand mounting and Echo clones. Replacing it with the OG is a separate, larger piece of work and is not done.
- **Choice:** "YOUR OG: ON/OFF" on the title and pause menus, saved as `chagy.og` = `1` or `0`. That is the only OG-related thing stored. Guests, previews and older runtimes get no companion, no portrait and no buttons.
- **Check hooks (`?debug` only):** `__chagy.companion`, `showOgRecipe(look, character)`, `parseOgRecipe(look, character)`.

## OG Radio (SPEC 5)

- **What it is:** the OpenGame page plays the music. The game sends play, pause and skip and hears back what is playing. It exists only on an OpenGame page; under `opengame dev`, offline and on any other host the radio is `unavailable` and the game shows no radio UI and keeps its own music.
- **Pieces:** `src/core/radio/radioRules.ts` (pure rules and the picker theme), `src/platform/radioService.ts` (the logic, written against a radio-shaped object), `og.ts` (`createGameRadio`, the only SDK import), `src/ui/MusicUi.ts` (the Music screen, the now-playing line and Play again), `AudioEngine.setMusicSuppressed`.
- **Never auto-starts:** the only call to `radio.play()` is `playAgain()`, from the player's click on "Play again". Choosing OG Radio only changes a preference. Everything else is the SDK picker's own buttons, which the player presses.
- **Soundtrack:** Original (default) or OG Radio, saved as `chagy.soundtrack`. While OG Radio is chosen and playing, a `musicGate` after the music bus silences the game's own music. Sound effects are never touched. When the radio pauses, the Original music returns.
- **Host mute:** the radio is not asked to play while the page has the game muted. After the unmute, "Play again" appears if the radio had been playing.
- **Keyboard:** while the Music screen is open, every key except Escape (close) and keyup stops at the overlay, so the picker's `P`, `N`, `S`, `R`, `/`, `-`, `=` and Space never reach the game's pause key.
- **Check hooks (`?debug` only):** `window.__ogRadioStub` supplies a stand-in radio; `__chagy.radio`, `__chagy.music`, `__chagy.mountRealPicker`. Not used in normal play.

## Challenges, no server (SPEC 6)

- **Code to world:** `src/core/social/challengeCode.ts`. A code is 4 to 12 of `A-Z0-9`; the ones the game makes use a 32-symbol alphabet with no `0`, `O`, `1` or `I` (8 symbols, from `crypto.getRandomValues`). `generateChallenge(code, version)` returns the same `DailyChallenge` shape as the daily from `hash32("challenge:" + code + ":" + major)`, so seed, modifier, contract order, storm seed and cage seed are the same on every device. The daily's numbers are unchanged (a test guards it).
- **Playing one:** a challenge runs on the daily machinery (8 minute timer, the modifier, reseeded RNG), labelled `CHALLENGE · <modifier>`. `SocialFeature.endRun` never records it as a Daily (no daily best, days played or week count); AGAIN replays the same code. Run mode is `challenge` for the run events and the leaderboard tag (the board already declares it, SPEC 3).
- **Joining:** `og.invite.code` is read after init. A valid code shows a title banner with the code and its modifier, and the title's start button plays it (one click, because browsers need a click for sound). An invalid code is ignored.
- **Sending:** after a run, on OpenGame only, "Challenge a friend" shows the code, `og.invite.link(code)` (or only the code when it is null), Copy and "Play it now". If the run was a challenge its own code is offered, so both players share a seed.
- **Never the game's own address:** on OpenGame (or any `opengame.gg` or `opengame.io` host) the old `?c=` share link is dropped and the share card prints "YAWAZONE on OpenGame" instead of the host. The image and text still share. Rules in `src/core/social/shareLinks.ts`.
- **Offline:** no challenge button, no banner. `players` in `opengame.json` stays `auto` (the brief's suggested `private 1..1` is refused by `opengame check`).
- **Results screen order:** result text, save line, Leaderboards and Challenge buttons and box, then the stats list, then AGAIN. The save line and buttons come first so the sticky AGAIN button never covers them on a short window.

## Settings, keys and the tutorial (SPEC 7, slice A)
- `chagy.profile` (v1, `src/core/profile/profile.ts`): volume multipliers, shake (`null` follows the OS), key bindings, `tutorialDone`. Reads never throw; unknown fields are dropped.
- Key rebinding translates the physical key to the logical code once in `Input` (`src/core/input/keymap.ts`), so the `consume('KeyX')` call sites are unchanged. Only A to Z and Space can be bound; a conflict swaps the two actions.
- Volume: `AudioEngine.setLevels` multiplies the master, music and SFX buses (`busLevel`); 1 is the old mix.
- Tutorial: `src/core/tutorial/tutorial.ts` is a pure state machine fed by `Game.onFrame`'s read-only `probe`; `TutorialUi` shows the prompt. It never changes play. Counters are read again when a step begins, so earlier actions do not count.
- Browser checks: `.og-cli/verify-settings.cjs` and `verify-offline.cjs` (offline needs `?debug&sw`).

## Run structure (SPEC 7, slice B)
- Victory: killing MARU calls `finish(true, 'victory')` in every run (it was Daily and challenge only). The run ends, the score (MARU's +5000 included) goes to the board as before, and the results kicker reads VICTORY. MARU no longer re-arms inside a run, because the run is over.
- Upgrades (`src/core/run/upgrades.ts`): at each tier-up (up to 4 per run) `bumpTier` queues a pick; `Game.runStructure` opens the picker once the frame is done and not ending. While the picker is open `Game.pickerOpen` stops `step()` (game time holds); Esc does not dismiss it. Effects live in `Game.upFx` and are multiplied next to `social.mods` at the damage, damage-taken, speed, dash, fire-rate and debt sites, so the Daily modifiers are never edited. Max health is `Game.maxHp` (base 100 plus upgrades).
- Offers and missions are seeded: a Daily or challenge uses its seed (same cards for the same earlier picks, same three missions), a normal run uses a random seed.
- Run missions (`src/core/run/runMissions.ts`): one each from combat, skill and progress. Each pays `MISSION_BONUS` (750) once. They are separate from the older rolling contracts in `core/missions.ts`.
- Browser check: `.og-cli/verify-slice-b.cjs`.

## Meta progression (SPEC 7, slice C)
- Save: `chagy.profile` is now version 2. `progress` holds coins, lifetime coins earned, runs, wins, the board, owned items and the three equipped slots. Version 1 saves read with default progress. Bad values are repaired on read (equipped items must be owned, the board is always three different goals).
- Coins: only from playing, on the player's device. A run under 20 seconds pays 0 and does not count. Pay is score/1000 (max 40) + 5 per tier + 60 for a victory + 20 per run mission + 5, at most 185 per run. Board goals pay their own coins when they fill.
- Board (`core/meta/board.ts`): 3 goals that count across runs; a filled goal pays once, can unlock an item, and is replaced by a seeded draw from the board's own counter.
- Shop (`core/meta/shop.ts`): dash trail and crosshair colours (cosmetic only) and a starting upgrade. The starting upgrade applies to normal runs only, never to a Daily or a challenge. Level gate: the better of the OpenGame level (when known) and a local rank (1 + coins earned / 400), so the shop works offline.
- No real money, no chain, nothing leaves the device. The OG recipe is still never saved.
- Browser check: `.og-cli/verify-slice-c.cjs`.

## Feel and accessibility (SPEC 7, slice D)
- Motion policy (`src/core/feel/motion.ts`): the shake setting and the system's reduced-motion request give one answer used everywhere. Shake off: no screen shake, no camera kick (field of view, roll), no HUD jitter. System reduced motion: the same even if shake is set on, plus `body.calm` (decorative UI animation off, the loading spinner stays) and a hit-stop 0.4x as long. Hit-stop is never removed.
- Hostile fire is an octahedron (diamond) and friendly fire is the streak, so the two differ by shape and not only colour. A shot reflected by the Aegis shield becomes a streak. The crosshair is solid, dashed (blocked) or dotted (empty).
- Text floor: `--fs-min` (11px). Every font size below 11px in `style.css` and `social.css` is `max(var(--fs-min), Npx)`. Run missions have a short wording on touch screens and sit in the left column there, clear of the thumb buttons.
- Browser checks: `.og-cli/verify-slice-d.cjs` (policy, shapes, text floor, clipping, overflow at 1024x640, 800x500 and 844x390 touch) and `.og-cli/audit-text.cjs`.

## Performance and resilience (SPEC 8)
- Loading: files the title waits for report bytes to `core/perf/loadProgress.ts`; the bar follows them. The squirrel and PAKO models load after the title is playable (`Game.startBackgroundLoads`) with a procedural stand-in meanwhile.
- Graphics modes: `core/perf/qualityMode.ts` (Auto, High, Medium, Low). `chagy.quality` stores `auto` or a tier. Auto steps down only, never saves. Per-tier caps live in `QUALITY_TIERS[tier].caps`.
- Caps: particles and decals are rings sized by the tier, live shots are capped (oldest dropped), the idle bullet pool is 96, hostiles are capped at 40.
- Context loss: `Game` listens on the canvas from construction; it pauses, stops drawing while lost, rebuilds render targets on restore, and from the second loss steps the tier down.
- Resize: `scheduleResize` coalesces every trigger into one resize per frame; `GameRenderer.resize` skips unchanged sizes.
- Disposal: `render/disposeTree.ts` frees the geometry and materials of anything thrown away (pizza slices, cages).
- Tools: `scripts/soak.cjs`, `leak-hunt.cjs`, `verify-resilience.cjs`, `verify-loading.cjs`, `perf-baseline.cjs`. The numbers are in `docs/PERF_BASELINE.md`.

## Release pipeline (SPEC 9)
- `scripts/og-check.mjs` (repair loop), `lint-filenames.mjs`, `preempt.mjs`, `predeploy.mjs`, `hook-predeploy.mjs`; pure logic in `scripts/lib/`. `npm run og:check | lint:files | preempt | predeploy`.
- Hooks in `.kiro/hooks`: manifest save runs `og-check`; any `opengame deploy | publish | submit` command is checked first and then needs the owner's confirmation; a new asset is name-linted.
- Runbook: `docs/RELEASE.md`. Latest report: `docs/DEPLOY_REPORT.md`. Accepted findings: `scripts/known-findings.json`.

## QA (SPEC 10)
- `docs/QA_REPORT.md` is the matrix and its results; `docs/SUBMISSION.md` holds the entry plan, the proposed page copy and the publish checklist.
- Scripts: `qa-windows.cjs` (the five OpenGame window sizes plus four, touch), `qa-controls.cjs`, `qa-offline.cjs`, `qa-features.cjs` (offline, `opengame dev` guest and signed-in, leaderboards, OG, radio with a stand-in, invites, seeds), `qa-memory.cjs`, `qa-shots.cjs`. They need `playwright`; `qa-features` also needs the `opengame` CLI on PATH.
