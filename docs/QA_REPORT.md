# QA report

Run 2026-12-11 on the SPEC 10 branch (build of this commit), in a Linux sandbox with **no GPU** and **one browser engine (Chromium 159)**. Every line below says whether it was run, and where it was not, why. Nothing is rounded up.

Re-run everything with `npm run build` and then the commands in the last section.

## Verdict

| Area | State |
|---|---|
| Chromium: windows, controls, modes, features | **Pass** (the checks below), 4 items not testable without the hosted service |
| Firefox, Safari, Edge, real Chrome | **Not run.** The sandbox cannot start them. Syntax and style compatibility was checked statically; a manual checklist is below for the owner |
| Hosted preview | **Not run by me.** The owner reported that the preview "went well, including the radio and the invite link" (2026-12-10). Leaderboards, career XP and the OG portrait were not named in that report |
| Jam rules | Everything checkable passes. **Two items need the owner**: whether the game counts as "made during the Jam" (the largest risk), and the rights to the squirrel, PAKO and world models |
| Performance targets (50 MB, 10 s, 1.2 GB, 45 fps at 1080p) | Download and time pass. **Peak memory and frame rate cannot be judged without a GPU** |

## 1. Browsers

| Browser | Run? | Result |
|---|---|---|
| Chromium 159 (the engine of Chrome and Edge) | Yes | All browser checks below pass |
| Google Chrome, Microsoft Edge | No | Same engine as Chromium, so the same code paths, but not the shipped browsers |
| Firefox | No | Playwright's Firefox downloads but does not start here: the host lacks GTK and a newer NSS, and the file system is read-only, so nothing can be installed |
| Safari (desktop) | No | WebKit is not available here |

Static check, which proves the code parses and nothing more: the built JavaScript was passed to esbuild with the targets `chrome107`, `edge107`, `firefox104` and `safari16` (`npx esbuild --target=<t> dist/assets/index-*.js`). There was no error for any target.

Features the game needs that older browsers lack, and what happens there:

| Feature | Where used | Needs | Without it |
|---|---|---|---|
| `color-mix()` | 4 glows in `style.css` | Chrome 111, Firefox 113, Safari 16.2 | the glow is not drawn, the element still works |
| `dvh` units | 3 places | Chrome 108, Firefox 101, Safari 15.4 | falls back to the line before it |
| individual `translate:` property | 14 places | Chrome 104, Firefox 72, Safari 14.1 | the element is not centred (older than any browser the jam is likely to use) |
| `backdrop-filter` | the dim screens | Safari 18 unprefixed | no blur behind menus |
| `OffscreenCanvas` | the share card | checked with `typeof` first | a normal canvas is used |
| `AudioContext` | the audio engine | falls back to `webkitAudioContext` | none needed |

**Manual checklist for Firefox, Safari and Edge (about 10 minutes each).** Open the published page, then:
1. The title draws and the button says ENTER YAWA ZONE within 10 seconds. 2. Click it; CHAGY appears, WASD moves him, the mouse aims, hold left button fires after pressing 1. 3. Space dashes. 4. Esc pauses; Settings opens; rebind Dash to T, play, it dashes. 5. Resize the window while playing; the picture fills it. 6. Make the window 1024×640; the title scrolls. 7. Press F11 or use the fullscreen key; the picture follows. 8. Die; the results show, and the Leaderboards button opens a list. 9. Open DevTools, Console: no red errors. 10. Paste this in the Console and send me the line it prints:
```js
(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); return JSON.stringify({ ua: navigator.userAgent, webgl2: !!g, gpu: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'hidden', dpr: devicePixelRatio, perf: window.__chagyPerf ? window.__chagyPerf() : 'add ?debug to the address for the fps readout' }); })()
```
Add `?debug` to the address for the on-screen fps line, and write down what it shows after 60 seconds of play.

## 2. Window sizes (`scripts/qa-windows.cjs`, 61 checks, all pass)

For each size: the canvas and camera match the window, the title and the HUD have no text under 11 px, nothing is cut off or outside the window, no touch controls on a desktop, a live resize into the next size works, no page errors.

| Size | Source of the size | Result |
|---|---|---|
| 1920×1080 | OpenGame size 1 (the one everything is judged against) | pass |
| 1366×768 | OpenGame size 2 | pass |
| 2560×1440 | OpenGame size 3 | pass |
| 3440×1440 | OpenGame size 4 | pass |
| 1024×640 | OpenGame size 5 | pass |
| 2560×1080 ultrawide, 1280×720, 1024×768, 800×500 | extra | pass |

**A real bug was found and fixed here.** On any window under about 940 px high the title screen was centred but taller than the window and could not scroll: the top and bottom were cut off and the controls and premise below the buttons could not be reached. The title now scrolls and starts at the top (`src/style.css`, the last block). Seen at 1366×768, 1280×720, 1024×768, 1024×640 and 800×500 before the fix; all pass after it.

## 3. Modes

| Mode | Run? | What was checked (`scripts/qa-features.cjs`) |
|---|---|---|
| Offline (plain static server, no OpenGame page) | Yes, 7 checks pass | mode is offline; leaderboard, level, OG, radio and challenge controls are hidden; a run ends with the local best saved and no board call; no save line; nothing left the machine; no page errors; an invite code in the address does nothing |
| Offline with the service worker (reload with the network off) | Yes, 2 checks pass (`scripts/qa-offline.cjs`) | the game boots from the cache, and a saved setting is kept |
| `opengame dev`, guest | Yes, 5 pass, 1 not testable | leaderboards on, no avatar, a plain save line, own row found and marked |
| `opengame dev`, `?og-dev-player=signed-in` | Yes, see section 4 | |
| Hosted private preview | **No** | the owner played it and reported it "went well", radio and invite link included. Leaderboards, career XP and the OG portrait on the real service have no report either way |

## 4. Features (`scripts/qa-features.cjs`: 59 pass, 0 fail, 4 not testable)

| Feature | Result | Notes |
|---|---|---|
| Leaderboards | pass | one tab per mode plus All, a column sorts, "around me" marks the player, the Career board switches in, a failed read says one plain sentence with a retry and no code, a hostile name is drawn as text, Escape closes it. Runs are saved with a plain line ("New best! Saved") |
| Career XP and level line | **not testable here** | the dev server keeps no career rows. The XP sum and the "LEVEL n · XP" label are covered by unit tests; the hosted check is still open |
| OG portrait | pass, with a limit | the HUD and results images point at the OpenGame avatar address at 64 px. The pictures themselves come from opengame.io, which this sandbox browser did not load; the game hides a picture that fails to load (unit tested). The "YOUR OG" toggle shows only with an avatar |
| OG companion | pass | the companion's model code is fetched only when an OG exists (the `ogModel` chunk was requested) |
| The recipe is never stored | pass | after sign-in, a search of local storage, session storage and cookies finds no part of it |
| Radio | pass with a stand-in radio | with no radio the Music buttons are hidden (the real SDK under `opengame dev`); with one, the picker is mounted when the panel opens and destroyed when it closes, choosing OG Radio is saved and does not start playback, starting a run does not start it, the now-playing line shows the attribution, the game's own music is held back while it plays. Real playback happens only on an OpenGame page; the owner reported it works on the preview |
| Host mute and pause | pass | the page's mute silences the game and un-mute restores it; a host pause pauses the run |
| Events | pass | `run_start` and `run_end` go through the SDK |
| Invite round trip | pass | "Challenge a friend" gives an 8-character code without 0, O, 1, I; the link carries `?join=CODE` and is never an opengame.gg address; Copy works; the friend's page shows the banner; the friend's run starts and ends as a challenge with the sender's code; a challenge is not recorded as a Daily |
| Invite link on the real service | **not testable here** | the dev server returns its own address. The owner reported the link works on the preview |
| Seeds | pass | the sender and the friend get the same world for the same code; Play again repeats it; two players get the same Daily on the same UTC day; different days differ |
| Bad invite codes | pass | too short, too long and bad characters are ignored. The SDK tidies the address first (`ab-cd` becomes `ABCD`, which is valid); `0O1IABCD` is accepted by design (only the codes the game makes avoid those letters) |
| Guest naming "Guest" | not testable here | the dev server names every player "dev"; the rule is unit tested |

## 5. Controls

| Control | Result |
|---|---|
| Keyboard and mouse, the whole game | pass (`scripts/qa-controls.cjs`, 37 checks): rebinding with swap, reset and persistence, volume, shake, credits layering, tutorial steps, pause, Settings from the pause menu, keys inside a menu do not reach the game, 1024×640 fit |
| Touch, optional | pass (`scripts/qa-windows.cjs`): the touch layout switches on at 844×390, the controls show in a run, the DASH button dashes, no text under 11 px, nothing cut off; a phone held upright shows the rotate card and holds the run |
| Gamepad | **none.** The game has no gamepad support (the jam calls it optional) |
| Rebindable keys | pass: letters and Space, with Esc, 1 to 7 and the arrows fixed |

## 6. Performance against the jam's targets

| Target | Measured here | State |
|---|---|---|
| Download before the first playable frame under 50 MB | 5.9 MB (13.7 MB for the whole build) | pass |
| Time to playable under 10 s | 10.2 s on a 5 Mbit/s link with uncompressed files; 4.7 to 5.3 s at 12 Mbit/s; 0.8 s on loopback | pass, borderline on a slow link (`docs/PERF_BASELINE.md`) |
| Renders something within 30 s | first frame under 1 s on loopback, about 10 s at 5 Mbit/s | pass |
| Peak memory under 1.2 GB over a 3 minute run | JS heap 54 to 58 MB. The browser as a whole reached 1.74 GB, but with software drawing at 1080p the frame buffers live in ordinary memory, so that number is an upper bound for a machine with a GPU | **cannot be judged here** (`scripts/qa-memory.cjs`). The largest GPU cost is the 4x antialiased half-float render target; if review warns about memory, lowering its sample count on the Medium tier is the first thing to try |
| Median frame rate 45 fps or better at 1080p | not measurable (about 4 fps in software) | **unmeasured.** The game has caps and a draw-call budget per tier (SPEC 8); the first real number must come from a device |
| Works at every size | pass, section 2 | pass |
| Long run | 30 game minutes, no growth in heap or GPU objects beyond the allowances (`docs/PERF_BASELINE.md`) | pass |

## 7. Rules re-check (opengame.io/rules, read 2026-12-11)

| Rule | State | Evidence |
|---|---|---|
| Static files, `index.html` at the root | pass | `opengame check . --build` exit 0; 44 files |
| Any engine, runs in a desktop browser | pass | three.js; declared engine is auto and the bundle loads three |
| No download, no login, no key or invite code before play | pass | the start button needs nothing; the title never asks who the player is |
| Network: first frame without it | pass | offline run, nothing leaves the machine offline, service worker reload |
| Free to play: the game takes no payment of any kind | pass | forbidden-content scan clean (payments rule); the shop spends in-game coins earned by playing |
| No crypto | pass | scan clean; the squirrel model's IPFS origin is a download source for a file, not a feature (see the rights row) |
| No ads, no ad pixels, no session recording | pass | scan clean; the only usage reports are SDK events |
| Desktop only, fully playable with mouse and keyboard | pass | all controls above; touch is an optional extra |
| Window sizes | pass | five sizes plus four |
| Limits: 4 GB, 5 GB unpacked, 25,000 files, case-sensitive names | pass | 13.7 MB, 44 files; `npm run lint:files` clean |
| Must-pass checks: malware, archive, index.html, boots and renders, no disallowed origins | expected pass | the origins the game contacts are the SDK and `opengame.io/api/avatars` images; the rest cannot be run here |
| Warn checks: download, time to playable, memory, frame rate, sizes | see section 6 | |
| A complete game, not a prototype | owner's judgement | a full loop with a boss win, missions, upgrades, a shop, daily and friend challenges; about 810 unit tests and the browser checks above |
| **You own it: every asset is yours or properly licensed** | **open: needs the owner** | `docs/ASSETS.md` says the squirrel model was "retrieved from IPFS via Pinata; verify and document rights before redistribution", the PAKO model's "source and rights should be confirmed", and the world models are "supplied by the project owner". CHAGY, the tower and the cottage came from Meshy AI, whose plan terms must allow this use. The credits screen states exactly this. If a model's rights cannot be confirmed, the game has a procedural stand-in for the allies, so it can be removed without breaking play |
| **Made during the Jam** (entries opened 18 November) | **open: the largest risk** | `docs/DEV_HISTORY.md`: the repository's first commit is 2026-12-08 and imports a finished 46,000-line game that was built for another contest with a 4 December deadline. The owner stated on 2026-12-10 that most game-specific content is new since the jam started; git does not show it, and no dated evidence has been given. The rules disqualify "a game or project that was already in development before entries opened", may ask for development history, and check winners. Work done in this jam is real and large (SPECs 2 to 9: the OpenGame layer, boards, the OG, radio, challenges, settings, tutorial, upgrades, missions, shop, accessibility, performance, release pipeline), but the core loop, enemies, boss and world are older. This is a decision for the owner, not something code can fix. The no-risk alternative is to publish outside the jam (`--no-jam`) |
| Up to two entries, one account | open | the account has used 0 of 2 jam entries; one older game exists on the account and was taken down |
| Only published entries are judged | open | nothing is published yet. Publishing needs the owner's yes; see `docs/SUBMISSION.md` |
| Deadline 18 December 2026, 11:59 pm PT; the judged version must be live within 24 hours of the close | open | schedule in `docs/SUBMISSION.md` |
| AI tools allowed if their terms allow | owner to confirm | Meshy for three models |
| Content and conduct | expected pass | robots, squirrels and a time-debt story; no sexual or hateful content |

## 8. Open items for the owner, in order

1. **Made-during-the-jam decision.** Keep entering, or publish outside the jam. If entering, gather dated evidence (original repo history, backups, file dates) for the work after 18 November.
2. **Model rights.** Squirrel (IPFS), PAKO, the world and enemy models, and the Meshy plan terms.
3. **Genre track** (the recommendation is in `docs/SUBMISSION.md`).
4. **Models list** the game was made with (the jam form's own list).
5. **A browser pass** on Firefox, Safari and Edge with the checklist in section 1, and a hosted pass on leaderboards, career XP and the OG portrait.
6. **A real frame-rate number** from a laptop with a GPU (`?debug` readout after 60 seconds), at 1920×1080.
7. Approve a second private preview (fresh login, only on your yes), play it, then approve the publish.

## 9. Re-running

```
npm run build
node scripts/qa-windows.cjs          # window sizes and touch
node scripts/qa-controls.cjs         # keyboard, rebinding, tutorial
node scripts/qa-offline.cjs          # offline reload
node scripts/qa-features.cjs         # needs `opengame` on PATH: modes and features
node scripts/qa-memory.cjs           # memory curve (software drawing)
node scripts/verify-resilience.cjs   # modes, caps, context loss, resize
node scripts/verify-loading.cjs      # loading bar, deferred models
node scripts/soak.cjs --minutes=30   # long run
npm run predeploy                    # the release checks
```
Each needs `playwright` (set `NODE_PATH` and `PLAYWRIGHT_BROWSERS_PATH`).
