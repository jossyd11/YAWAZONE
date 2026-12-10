/**
 * The game's one gateway to OpenGame, written against an SDK-shaped object so tests can pass a
 * mock. `src/platform/og.ts` builds the real instance; no other file may import the SDK.
 *
 * Rules this file keeps (see .kiro/steering/opengame-jam.md):
 * - Nothing here blocks boot. `start()` never rejects and the game never awaits it.
 * - Every call returns `{ ok, ... }` and never throws to the game.
 * - The player never sees an error code: `message` is a plain sentence.
 * - The player's avatar recipe is never read, held or exposed here.
 */
import { friendlyMessage } from '../core/platform/ogMessages';
import type { PageEntry, PageLike } from '../core/leaderboard/viewModel';

/** How long to wait for `init()` before running offline (ms). The SDK itself waits up to 4 s. */
export const INIT_TIMEOUT_MS = 6000;

export type DevPlayer = 'guest' | 'signed-in' | 'no-handle';
const DEV_PLAYERS: readonly DevPlayer[] = ['guest', 'signed-in', 'no-handle'];

/**
 * hosted: running on OpenGame. local: the `opengame dev` mock. offline: nothing is available,
 * so the game plays alone with local scores, the default character and its own music.
 */
export type OgMode = 'starting' | 'hosted' | 'local' | 'offline';

export type OgResult<T = void> = { ok: true; value: T } | { ok: false; error: string; message: string };

/** What the game may know about the player. No avatar, by design. */
export interface GamePlayer {
  readonly id: string | null;
  readonly handle: string | null;
  readonly signedIn: boolean;
}

/** The part of the SDK client this layer uses. The real `og` satisfies it. */
export interface SdkLike {
  init(options?: { manifest?: unknown; dev?: { player?: DevPlayer } }): Promise<unknown>;
  ready(): void;
  readonly env: { readonly connected: boolean; readonly preview: boolean; readonly capabilities: readonly string[] };
  readonly player: {
    readonly id: string | null;
    readonly handle: string | null;
    readonly signedIn: boolean;
    onChange(listener: (player: { id: string | null; handle: string | null; signedIn: boolean }) => void): () => void;
    requestSignIn(): { ok: boolean; error?: string; reason?: string };
    stats(): Promise<SdkResult<PlayerStatsLike>>;
  };
  leaderboard(key: string): SdkBoardLike;
  readonly audio: { onHostMute(listener: (muted: boolean) => void): () => void };
  onPause(listener: (paused: boolean) => void): () => void;
  readonly invite: { readonly code: string | null; link(code: string): string | null };
  track(name: string, props?: Record<string, unknown>): { ok: boolean; error?: string; reason?: string };
  openLink(url: string): Promise<{ ok: boolean; error?: string; reason?: string }>;
  dispose(): void;
}

/** A run sent to a board: the score, a number per column, a tag per variant, and short context. */
export interface RunPayload {
  value: number;
  stats: Record<string, number>;
  tags: Record<string, string>;
  meta?: { mode?: string; duration_ms?: number };
}

export interface ScoreReceiptLike {
  score: number;
  state: 'ok' | 'clamped' | 'rejected';
  best: boolean;
  preview: boolean;
  ignored: readonly string[];
}

/** Read options for `top`, `me` and `around`. */
export interface BoardQuery {
  sort?: string;
  filter?: Record<string, string>;
  limit?: number;
  offset?: number;
}

type SdkResult<T> = { ok: true; value: T } | { ok: false; error: string; reason?: string };

/** What the game reads back as the player's entry on each board (`og.player.stats()`). */
export interface PlayerStatsLike {
  boards: ReadonlyArray<{
    board: string;
    label: string | null;
    keep: string;
    entry: { score: number; stats: Readonly<Record<string, number>>; tags: Readonly<Record<string, string>> } | null;
  }>;
  preview: boolean;
}

/** One declared board in the SDK. */
export interface SdkBoardLike {
  submitRun(run: RunPayload): Promise<SdkResult<ScoreReceiptLike>>;
  top(options?: BoardQuery): Promise<SdkResult<PageLike>>;
  me(options?: BoardQuery): Promise<SdkResult<PageEntry | null>>;
  around(options?: BoardQuery): Promise<SdkResult<PageLike>>;
}

export interface OgServiceOptions {
  /** `opengame.json`, handed to the local mock so board settings exist when served by `opengame dev`. */
  manifest?: unknown;
  /** `location.search`, read for `?og-dev-player=`. */
  search?: string;
  /** Override `INIT_TIMEOUT_MS` (tests). */
  initTimeoutMs?: number;
}

export interface OgService {
  readonly mode: OgMode;
  readonly capabilities: readonly string[];
  has(capability: string): boolean;
  /** Starts `init()` in the background. Idempotent. Never rejects. Do not await it during boot. */
  start(): Promise<OgMode>;
  /** Tells OpenGame the first frame the player can control is up. Sent once. */
  ready(): void;
  player(): GamePlayer;
  /** Calls `fn` now and again on every change (a guest can sign in mid-game and the id can change). */
  onPlayerChange(fn: (player: GamePlayer) => void): () => void;
  onModeChange(fn: (mode: OgMode) => void): () => void;
  requestSignIn(): OgResult;
  /** Calls `fn` now with the current value, then on each change. */
  onHostPause(fn: (paused: boolean) => void): () => void;
  /** Calls `fn` now with the current value, then on each change. */
  onHostMute(fn: (muted: boolean) => void): () => void;
  readonly invite: { code(): string | null; link(code: string): string | null };
  /**
   * Leaderboard calls. Each answers `unavailable` without touching the SDK when the page does not offer
   * leaderboards (offline), never throws, and gives a plain `message` instead of a code.
   */
  readonly boards: {
    submitRun(board: string, run: RunPayload): Promise<OgResult<ScoreReceiptLike>>;
    top(board: string, query?: BoardQuery): Promise<OgResult<PageLike>>;
    me(board: string, query?: BoardQuery): Promise<OgResult<PageEntry | null>>;
    around(board: string, query?: BoardQuery): Promise<OgResult<PageLike>>;
    playerStats(): Promise<OgResult<PlayerStatsLike>>;
  };
  track(name: string, props?: Record<string, unknown>): OgResult;
  openLink(url: string): Promise<OgResult>;
  dispose(): void;
}

/** The only property keys the platform accepts on an event. */
export const EVENT_PROP_KEYS: readonly string[] = ['level', 'mode', 'difficulty', 'score', 'duration_ms', 'result', 'step', 'board', 'fps', 'heap_mb', 'sample_rate'];
const EVENT_NAME = /^[a-z][a-z0-9_]{0,47}$/;
const MAX_STRING = 120;

/** The pretend player named in the URL, if it is one the SDK's mock knows. */
export function readDevPlayer(search: string | undefined): DevPlayer | undefined {
  if (!search) return undefined;
  try {
    const v = new URLSearchParams(search).get('og-dev-player');
    return DEV_PLAYERS.find((p) => p === v);
  } catch {
    return undefined;
  }
}

/** Keeps allowed keys with finite numbers, booleans or short strings; drops everything else. */
export function cleanEventProps(props: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!props || typeof props !== 'object') return out;
  for (const key of EVENT_PROP_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(props, key)) continue;
    const v = props[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
    else if (typeof v === 'boolean') out[key] = v;
    else if (typeof v === 'string') out[key] = v.slice(0, MAX_STRING);
  }
  return out;
}

const GUEST: GamePlayer = { id: null, handle: null, signedIn: false };

function fail(error: string): { ok: false; error: string; message: string } {
  return { ok: false, error, message: friendlyMessage(error) };
}

function fromSdk(r: { ok: boolean; error?: string; reason?: string } | undefined): OgResult {
  if (r && r.ok) return { ok: true, value: undefined };
  return fail(r && typeof r.error === 'string' ? r.error : 'invalid_response');
}

export function createOgService(sdk: SdkLike, options: OgServiceOptions = {}): OgService {
  const timeoutMs = options.initTimeoutMs ?? INIT_TIMEOUT_MS;

  let mode: OgMode = 'starting';
  let initDone = false;
  let initFailed = false;
  let timedOut = false;
  let startPromise: Promise<OgMode> | null = null;
  let readySent = false;
  let hostMuted = false;
  let hostPaused = false;
  let current: GamePlayer = GUEST;
  let disposed = false;
  const unsubscribers: Array<() => void> = [];
  const playerListeners = new Set<(p: GamePlayer) => void>();
  const modeListeners = new Set<(m: OgMode) => void>();
  const muteListeners = new Set<(m: boolean) => void>();
  const pauseListeners = new Set<(p: boolean) => void>();

  function safe<T>(fn: () => T, fallback: T): T {
    try {
      return fn();
    } catch {
      return fallback;
    }
  }

  function emit<T>(set: Set<(v: T) => void>, value: T): void {
    for (const fn of [...set]) {
      try {
        fn(value);
      } catch {
        /* a listener's bug must not break the others or the game */
      }
    }
  }

  function capabilities(): readonly string[] {
    return safe(() => [...sdk.env.capabilities], [] as string[]);
  }

  function computeMode(): OgMode {
    if (disposed || initFailed) return 'offline';
    if (!initDone) return timedOut ? 'offline' : 'starting';
    if (safe(() => sdk.env.connected, false)) return 'hosted';
    return capabilities().length > 0 ? 'local' : 'offline';
  }

  function refreshMode(): void {
    const next = computeMode();
    if (next === mode) return;
    mode = next;
    emit(modeListeners, mode);
  }

  function readPlayer(): GamePlayer {
    return safe(() => ({ id: sdk.player.id ?? null, handle: sdk.player.handle ?? null, signedIn: !!sdk.player.signedIn }), GUEST);
  }

  function subscribe(): void {
    // Registered before init resolves, so the handshake the page starts while the game loads is not missed.
    const add = (fn: () => () => void) => {
      const off = safe(fn, null as (() => void) | null);
      if (typeof off === 'function') unsubscribers.push(off);
    };
    add(() => sdk.player.onChange((p) => {
      current = { id: p.id ?? null, handle: p.handle ?? null, signedIn: !!p.signedIn };
      emit(playerListeners, current);
    }));
    add(() => sdk.audio.onHostMute((m) => {
      hostMuted = !!m;
      emit(muteListeners, hostMuted);
    }));
    add(() => sdk.onPause((p) => {
      hostPaused = !!p;
      emit(pauseListeners, hostPaused);
    }));
  }

  function start(): Promise<OgMode> {
    if (startPromise) return startPromise;
    if (disposed) return Promise.resolve('offline');
    subscribe();
    current = readPlayer();

    const dev = readDevPlayer(options.search);
    const initOptions: { manifest?: unknown; dev?: { player?: DevPlayer } } = {};
    if (options.manifest !== undefined) initOptions.manifest = options.manifest;
    if (dev) initOptions.dev = { player: dev };

    const timer = setTimeout(() => {
      if (initDone || initFailed) return;
      timedOut = true;
      refreshMode();
    }, timeoutMs);

    startPromise = Promise.resolve()
      .then(() => sdk.init(initOptions))
      .then(
        () => { initDone = true; },
        () => { initFailed = true; },
      )
      .then(() => {
        clearTimeout(timer);
        if (initDone) {
          // identity may have arrived with the handshake; read it again now that init is done
          current = readPlayer();
          emit(playerListeners, current);
        }
        refreshMode();
        return mode;
      });
    return startPromise;
  }

  /** Runs a leaderboard call if the page offers leaderboards; any throw or odd answer becomes a plain failure. */
  async function callBoard<T>(call: (s: SdkLike) => Promise<SdkResult<T>>): Promise<OgResult<T>> {
    if (!service.has('leaderboards')) return fail('unavailable');
    try {
      const r = await call(sdk);
      if (r && r.ok === true) return { ok: true, value: r.value };
      return fail(r && typeof r.error === 'string' ? r.error : 'invalid_response');
    } catch {
      return fail('invalid_response');
    }
  }

  const service: OgService = {
    get mode() { return mode; },
    get capabilities() { return capabilities(); },
    has: (capability) => mode !== 'offline' && capabilities().includes(capability),
    start,
    ready() {
      if (readySent || disposed) return;
      readySent = true;
      safe(() => sdk.ready(), undefined);
    },
    player: () => current,
    onPlayerChange(fn) {
      playerListeners.add(fn);
      safe(() => fn(current), undefined);
      return () => { playerListeners.delete(fn); };
    },
    onModeChange(fn) {
      modeListeners.add(fn);
      return () => { modeListeners.delete(fn); };
    },
    requestSignIn() {
      if (!service.has('identity')) return fail('unavailable');
      return fromSdk(safe(() => sdk.player.requestSignIn(), undefined));
    },
    onHostPause(fn) {
      pauseListeners.add(fn);
      safe(() => fn(hostPaused), undefined);
      return () => { pauseListeners.delete(fn); };
    },
    onHostMute(fn) {
      muteListeners.add(fn);
      safe(() => fn(hostMuted), undefined);
      return () => { muteListeners.delete(fn); };
    },
    invite: {
      code: () => (mode === 'offline' ? null : safe(() => sdk.invite.code ?? null, null)),
      link: (code) => (mode === 'offline' ? null : safe(() => sdk.invite.link(code) ?? null, null)),
    },
    boards: {
      submitRun: (board, run) => callBoard((s) => s.leaderboard(board).submitRun(run)),
      top: (board, query) => callBoard((s) => s.leaderboard(board).top(query)),
      me: (board, query) => callBoard((s) => s.leaderboard(board).me(query)),
      around: (board, query) => callBoard((s) => s.leaderboard(board).around(query)),
      playerStats: () => callBoard((s) => s.player.stats()),
    },
    track(name, props) {
      if (mode === 'offline') return fail('unavailable');
      if (typeof name !== 'string' || !EVENT_NAME.test(name)) return fail('invalid_event');
      return fromSdk(safe(() => sdk.track(name, cleanEventProps(props)), undefined));
    },
    async openLink(url) {
      if (!service.has('external-links')) return fail('unavailable');
      try {
        return fromSdk(await sdk.openLink(url));
      } catch {
        return fail('invalid_response');
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const off of unsubscribers.splice(0)) safe(off, undefined);
      safe(() => sdk.dispose(), undefined);
      playerListeners.clear();
      modeListeners.clear();
      muteListeners.clear();
      pauseListeners.clear();
      mode = 'offline';
    },
  };
  return service;
}
