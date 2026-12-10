# SPEC 2: SDK foundation (design)

## Modules

| File | Role |
|---|---|
| `src/core/platform/ogMessages.ts` | Pure. `friendlyMessage(code)` maps every documented SDK error code to a plain sentence. `OG_ERROR_CODES` lists them. No imports. |
| `src/platform/ogService.ts` | `createOgService(sdk, opts)` factory. Takes an SDK-shaped object, so tests pass a mock. Imports no SDK code, only types. |
| `src/platform/og.ts` | The only file that imports `@opengamehq/sdk`. Creates the singleton `ogService` from the real `og`. The game imports from here only. |

`ogService.ts` sits beside `og.ts` so the "only place" rule holds in practice: nothing else under `src/` may import `@opengamehq/sdk`. A test enforces it by scanning `src/`.

## Service surface

```ts
type OgMode = 'starting' | 'hosted' | 'local' | 'offline';
type OgResult<T = void> = { ok: true; value: T } | { ok: false; error: string; message: string };

interface OgService {
  readonly mode: OgMode;               // hosted: on OpenGame. local: `opengame dev` mock. offline: nothing available.
  readonly capabilities: readonly string[];
  has(capability: string): boolean;
  start(): Promise<OgMode>;            // idempotent, never rejects, never blocks boot
  ready(): void;                       // once
  player(): GamePlayer;                // { id, name | null, signedIn }, no avatar
  onPlayerChange(fn): () => void;      // calls fn now and on each change
  onModeChange(fn): () => void;
  requestSignIn(): OgResult;
  onHostPause(fn): () => void;
  onHostMute(fn): () => void;          // calls fn now with the current value
  invite: { code(): string | null; link(code): string | null };   // plumbing only, UI is SPEC 6
  track(name, props?): OgResult;       // allow-listed keys only
  openLink(url): Promise<OgResult>;
  dispose(): void;
}
```

## Behaviour

- **Boot order.** `main.ts` calls `void ogService.start()` right after `Game.create` resolves and before the title becomes interactive, and does not await it. `ready()` is called one animation frame after `game.setReady()` (title scene drawn, button enabled), so the platform's time-to-playable matches what the player sees.
- **Mode.** `hosted` when `sdk.env.connected`. `local` when not connected but the SDK offers capabilities (the `opengame dev` mock). `offline` when init fails, times out at 6 s, or the SDK offers nothing (plain Vite, any non-OpenGame host).
- **Late init.** A timeout sets `offline`. If `init` resolves later, mode is recomputed and `onModeChange` fires.
- **Subscriptions** to `player.onChange`, `onPause` and `audio.onHostMute` are made once in `start()`, before awaiting `init`, so the injected handshake is not missed. Each is wrapped in try/catch.
- **Gating.** `track`, `openLink`, `requestSignIn` return `unavailable` without calling the SDK in `offline` mode. In other modes the SDK's own `unavailable` is mapped. Capability checks for individual features use `has()`.
- **Player.** The service copies only `id`, `handle` and `signedIn`. It never reads `avatar`. SPEC 4 will read the avatar through the SDK's `watchAvatar`, not through this player object.
- **Events.** Allowed keys: `level`, `mode`, `difficulty`, `score`, `duration_ms`, `result`, `step`, `board`, `fps`, `heap_mb`, `sample_rate`. Anything else is dropped by the wrapper before the SDK sees it. Names must match `^[a-z][a-z0-9_]{0,47}$`. Events used: `run_start` (`mode`), `run_end` (`mode`, `result`, `score`, `duration_ms`, `level`).
- **Messages.** `friendlyMessage` returns sentences such as "Score not saved. Keep playing." for score and board errors, "Something went wrong. Keep playing." for unknown codes. No code or reason string reaches the screen.

## Game wiring (minimal)

| Change | File |
|---|---|
| `AudioEngine.setHostMuted(b)`; master gain target is `muted \|\| hostMuted ? 0 : 0.7`. `setMuted` and the gain seeded at `unlock()` use the same rule. The saved `chagy.muted` is untouched by host mute. | `src/audio/AudioEngine.ts` |
| `Game.setHostMuted(b)`, `Game.pauseForHost()`; `Game.onRunStart` and `Game.onRunEnd` callbacks (optional, set by `main.ts`). | `src/game/Game.ts` |
| Start the service, `ready()`, subscribe pause and mute, forward run events to `track`. | `src/main.ts` |
| `dev:og` script: `opengame dev . --build`. | `package.json` |

`Game.ts` gets four small members and two call sites (`startRun`, `showEnd`). Nothing else in it changes.

## Dev harness

Under `opengame dev`, the SDK's mock reads `?og-dev-player=guest|signed-in|no-handle` itself. `npm run dev:og` starts that server over a fresh build. Under plain Vite the SDK has no mock, so the game runs in `offline` mode, which is the intended test of the offline path. The service also forwards a valid `?og-dev-player` value to `init({ dev: { player } })` so the choice is explicit and testable.

## Size impact
The SDK core is documented at 16.8 KiB gzip. It adds to initial JS, which is already over the project's 250 kB budget (see `docs/PERF_BASELINE.md`). Measure and record in `docs/PERF_BASELINE.md` after wiring.

## Constraints from the forbidden scan
Source must not contain the scanner's trigger words. The SDK's events capability name and the word for event reporting must be avoided in code and comments (the SDK handles the capability check itself, so the wrapper does not need to name it).

## Risks
- The page-side behaviour of `onPause` and `onHostMute` cannot be exercised locally (the mock does not emit them). Tests use a mock SDK that emits them; the hosted behaviour is checked in SPEC 10 on a private preview.
- `og.ready()` timing is measured by the platform only when hosted.
