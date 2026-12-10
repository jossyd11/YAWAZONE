---
inclusion: always
---
# YAWAZONE → OpenGame Game Jam #1: Master Brief for Kiro

Work the specs in the order given. **Hard deadline: 18 December, 11:59 pm PT.** Nothing can be published after that. Deploy allowance is 5 per 24 hours and 30 per hour, so do not burn deploys on things `opengame check` can catch locally. Ask the owner before every deploy or publish.

## 0. GATES

### Gate A. "Made during the Jam" eligibility (owner decision)
The jam started 17 November. Pre-existing games and projects already in development are not eligible, including remakes. Reusing an idea or mechanic, general-purpose code, asset packs and own libraries is allowed. OpenGame may ask for development history. Evidence lives in `docs/DEV_HISTORY.md`. Do not hide history (no squashing or rewriting commits).
Status: owner chose option 2 (most content is new since 17 Nov) on 2026-12-10. Git does not corroborate it; see `docs/DEV_HISTORY.md` section 7.

### Gate B. Strip everything the rules forbid (builds are refused for these)
Search the whole repo (source, assets, configs, HTML, plugins, export presets) and remove:
- **Ads / tracking:** AdMob, any ad SDK, ad pixels, session recording, Google Analytics, Firebase Analytics. Use SDK events for analytics.
- **Crypto:** Magic Eden API, Solana wallet adapter, TON, Avalanche, wallets, tokens, NFTs, mining, chain-touching "ownership" features.
- **Payments:** purchases, tips, donations, "support me" links, card forms, payment SDKs, links to pages that take money.
- **Sign-in walls:** any login, email capture, invite code or "who are you" gate before play. OpenGame supplies the player.
- **API keys in the build:** AI keys, service keys, TURN secrets. Keep server-side or remove the feature.
- **Mobile-only assumptions:** touch-only controls or mobile layouts as primary UI. Touch may remain as an optional extra; mouse and keyboard must fully play the game.
- **Branding leftovers:** every instance of "Kiroween" / "Kiroween 26" and the Kiroween track code.
- **Encrypted packs:** encrypted Godot `.pck` is refused.

Task: `scripts/forbidden-scan.mjs` greps for `admob`, `adsense`, `googletag`, `solana`, `wallet`, `magiceden`, `ton`-related SDK names, `nft`, `metamask`, `stripe`, `paypal`, `donate`, `kiroween`, `api_key`, `sk-`, `analytics`, `gtag`, `fbq`; prints file:line hits; exits non-zero on any hit. Wire it to a Kiro hook that runs before every deploy and on save of config files.

**Reward economy:** convert any reward/ownership economy into a soft, in-game-only currency (earned by playing, spent on in-game unlocks, no real money, no chain). Anything "owned" on-chain becomes a locally unlocked cosmetic or a career-board milestone.

### Gate C. Platform contract checks
- Desktop browser, fully playable with mouse + keyboard; controller optional.
- Responds to window resize (1280×720, 1920×1080, ultrawide, small laptop window).
- Static files only, `index.html` at build root, no server.
- First frame draws with **no network**. Every network feature has a graceful offline fallback.
- Limits: 4.0 GB packed, 5.0 GB unpacked, 25,000 files; aim far below (Performance is judged).
- Case-sensitive filenames.

## 1. STEERING CONTEXT
**Product:** YAWAZONE, browser game for the OpenGame Game Jam #1. Judges score five equal criteria: Creativity/originality, Depth, Fun, Performance, Visual fidelity. They want a complete, polished, replayable game.

**Principles for every change:**
1. Performance first: stable frame rate on an ordinary laptop beats visual ambition.
2. Offline-safe: every OpenGame feature is guarded by `og.capabilities` / `radio.available` and degrades silently.
3. Never block play: leaderboard, avatar and radio failures show a short plain message ("Score not saved. Keep playing.") and never an error code.
4. Do not store or transmit the player's avatar recipe.
5. Change nothing outside the scope of the current spec.

**Required reading:** https://docs.opengame.io/llms.txt, https://opengame.io/for-agents.md, guides: web-frameworks, leaderboards, leaderboard-runs, repair-loop, characters, avatar-style, radio, multiplayer, identity; reference: limits, runtimes; engines/threejs. Optional: `npx skills add opengamehq/opengame@opengame-performance`.

## SPEC 1. Discovery and baseline
- WHEN Kiro opens the repo, THE SYSTEM SHALL produce `docs/ARCHITECTURE.md` (engine and version, entry page, build command, output folder, asset pipeline, input, save system, audio, network calls, third-party SDKs).
- THE SYSTEM SHALL list every external network call and every dependency with its license.
- THE SYSTEM SHALL record load time, build size, and average/1%-low FPS on a mid-range laptop profile as `docs/PERF_BASELINE.md`.
- THE SYSTEM SHALL produce `docs/GAME_DESIGN_SNAPSHOT.md`: core loop, controls, win/lose, enemies, progression, mission types, economy.
- JavaScript branch: `npm i @opengamehq/sdk`; import `og`. Vite writes `dist/`.
Tasks: 1) `opengame init .` then `opengame check . --build`; commit `opengame.json`. 2) Record every finding in `docs/OG_FINDINGS.md`, fix per SPEC 9. 3) Install SDK and confirm `og.init()` resolves under `opengame dev`.

## SPEC 2. SDK foundation (`og` service layer)
One module, `src/platform/og.ts`, is the only place the game talks to OpenGame.
- Boot draws first frame and becomes interactive WITHOUT waiting on `og.init()`; init runs in background.
- IF `og.init()` fails or the page is not OpenGame, THEN run in offline mode (local best only, default character, own music).
- Expose `capabilities`; gate leaderboard, avatar, radio, invite on it.
- Re-read the player in `og.player.onChange`.
- Never show raw error codes; map to plain sentences.
- Respect `og.audio.onHostMute`.
- Use SDK events for analytics (no third-party analytics).
Tasks: wrapper with typed results (`{ok, value}` / `{ok:false, error}`), dev harness for `?og-dev-player=signed-in`, unit tests with a mocked SDK.

## SPEC 3. Leaderboards (runs, columns, modes, career XP)
Declare boards in `opengame.json` (max 25 boards; variant combinations ≤ 48). Map `columns` to real YAWAZONE stats from `GAME_DESIGN_SNAPSHOT.md`, each a finite number with sane `min`/`max`.
Template: board `zone_score` (`keep: "runs"`, `runsPerPlayer: 20`, columns kills/wave/combo/time, variant `mode` = standard/daily/challenge) and board `career` (`keep: "career"`, `from: "zone_score"`, `scoreAgg: "sum"`, scoreLabel XP, columns runs(count)/kills(sum)/best(max), same variants).
Rules:
- A career board's variants match the source board's. No `min`/`max`, cannot be submitted to, empty in local play.
- `submitRun({ value, stats, tags, meta })` once, at run end. Unknown stats dropped and named in `ignored`; unknown tag fails the run.
- `meta` accepts only strings `label`, `mode`, `level`, `character` and numbers `duration_ms`, `accuracy`, `combo`. Strings ≤ 24 chars, no email-like or long digit strings.
- Draw headings and tabs from `page.value.shape`.
- `top()` cached 30 s; show the player's row via `me()` rank, not an `isMe` flag. Show `name ?? "Guest"`.
- Scores are the game's claim; nothing may imply they are verified.
Requirements:
- WHEN a run ends, submit once, show "Saved" / "Score not saved. Keep playing.", celebrate new best when `best && state === "ok"`.
- WHEN the player opens Leaderboards, show tabs per mode, sortable columns, top 100, "around me" (10 either side).
- Read `og.player.stats()` after each run to drive level/XP in the main menu.
- Persist offline best locally; sync nothing offline.
- IF `rate_limited`, retry once after a minute; never spam.
Tests: in-bounds score `ok`; `me()` matches; worse score does not replace best; solo vs filtered reads differ; sort by `time` fastest first; over-`runsPerPlayer` replaces lowest; names as guest and signed-in; preview scores stay on the preview board.

## SPEC 4. Characters (the player's OG)
- Signed in with an OG: show portrait (`portraitUrl(avatar, {size})`) in HUD, results and leaderboard rows.
- Offer the OG as a playable skin/companion in YAWAZONE's art style via `watchAvatar`, keeping head ≈ 40% of height, head outline and colour, eye style, outfit. Light it with the scene's lighting.
- No OG: default character. Unknown part: default for that part.
- NEVER store the recipe (no localStorage, saves, analytics, server) or send it to other players.
- Check the OG standing and in motion.
Notes: pixel-art portraits scale by whole numbers with `NearestFilter`. Test with `?og-dev-player=signed-in`.

## SPEC 5. OG Radio
- "Music" panel in pause/settings with `radio.mountPicker(el, { theme })`, themed to YAWAZONE, destroyed when the menu closes.
- Soundtrack choice: Original (default) or OG Radio. Never auto-start.
- Hide the option when `radio.available` is false.
- Respect host mute via `og.audio.onHostMute`; offer Play again.
- Now-playing line using `attribution`.
- Pause keyboard handling while the picker has focus; `{ shortcuts: false }` if conflicts remain.
- Optional: duck volume during boss/cinematic moments, never above the player's level.
Notes: radio only plays on an OpenGame page; test in a private preview.

## SPEC 6. Social without servers: invite-link challenges
- Challenge code: 4–12 chars `A–Z 0–9` (avoid `0 O 1 I`), deterministically mapped to a seed + modifiers.
- WHEN a run ends, offer "Challenge a friend": `og.invite.link(code)`, fall back to the bare code when null.
- WHEN the game opens with `og.invite.code`, start the Challenge variant with that seed, tag runs `mode: "challenge"`.
- Daily: seed = UTC date, `mode: "daily"`.
- Never share the `*.opengame.gg` URL; only `opengame.io/g/<id>?join=CODE`.
- Optional co-op stretch only if all else is done. Otherwise set `"players": { "mode": "private", "min": 1, "max": 1 }` or omit.

## SPEC 7. Game expansion
Extend around the existing mechanics. Required: 1) onboarding (tutorial, keyboard+mouse controls, title, pause, settings with volume/quality/rebinding/resize-safe UI, credits); 2) run structure with results feeding SPEC 3; 3) depth systems (enemy variety, risk-reward pickups, 1-of-3 upgrades, synergies, mini/final boss, hazards, mutators for Daily/Challenge); 4) missions (3 per run + persistent board, granting soft currency and cosmetics); 5) meta progression (XP/levels from `og.player.stats()`, soft-currency shop, local versioned save with migration, never the OG recipe); 6) game feel (hit-stop, shake toggle, VFX, audio layers); 7) visual fidelity within budget; 8) audio credits and licences; 9) accessibility (remappable keys, colour-blind-safe cues, reduced motion/shake, readable small windows). Expansion commit messages must be descriptive.

## SPEC 8. Performance and resilience
Lazy-load heavy assets after the title screen with a real loading bar. 60 fps target. Low/Medium/High presets with auto-detect + manual override; caps on draw calls, shadows, particles, physics bodies. `index.html` stays uncompressed. Handle WebGL context loss, tab visibility pause, no unbounded allocation in runs. Verify resize and fullscreen. 30-minute soak with no leak growth. Record before/after in `docs/PERF_BASELINE.md`.

## SPEC 9. Repair loop and release pipeline
```
opengame check . --build   # fix findings before any deploy
opengame dev               # local server
```
Only when clean: `opengame deploy` (private preview, owner approval first), play fully, then publish from the deploy page.
Per finding, log in `docs/OG_FINDINGS.md`:
1. `fault`: `game` → change the game; `platform` → do NOT edit working code, follow `retry`; `unknown` → wait.
2. `certainty`: `certain` = deterministic; `heuristic` = read evidence before changing code.
3. Apply the smallest `fix`, run `verify`, then deploy.
4. Exit 5 / `fault: platform` → retry guidance only; `upload_restarted`, `deploy_day_limited`, `upload_expired` → follow `next`, or `opengame deploy . --json --idempotency-key "retry-$(date +%s)"`.
Pre-empt: `case-mismatch`, `static_build_required`, `missing-import`, `bare-import`, `ice-server`.
Hooks: save of `opengame.json` → `opengame check`; pre-deploy → forbidden-scan + `opengame check . --build` + size/file-count report; asset add → filename-case lint.

## SPEC 10. QA, submission and sponsor tracks
Test matrix in `docs/QA_REPORT.md`: browsers (Chrome, Firefox, Edge, Safari desktop), window sizes, modes (guest, `?og-dev-player=signed-in`, offline, hosted preview), features (leaderboards, career XP, OG portrait, radio, invite round trip, seeds), controls, rules re-check. Submission: one genre track (owner picks), game page copy and credits, demo video, confirm **published** status, max two entries per person.

## Schedule
Dec 10 Gate A/B, SPEC 1 · Dec 11 SPEC 2–3 · Dec 12 first preview deploy, SPEC 4 · Dec 13 SPEC 5–6 · Dec 14–15 SPEC 7 · Dec 16 SPEC 8 · Dec 17 SPEC 10 and publish a safe version · Dec 18 buffer. Publish a stable version by Dec 15–16.
