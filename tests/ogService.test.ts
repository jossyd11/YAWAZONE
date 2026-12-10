import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import {
  cleanEventProps,
  createOgService,
  EVENT_PROP_KEYS,
  INIT_TIMEOUT_MS,
  readDevPlayer,
  type OgService,
  type SdkLike,
} from '../src/platform/ogService';

type R = { ok: boolean; error?: string; reason?: string };

/** A controllable stand-in for the SDK client. */
function mockSdk(init: Partial<{ connected: boolean; caps: string[]; initImpl: () => Promise<unknown> }> = {}) {
  const state = {
    connected: init.connected ?? true,
    caps: init.caps ?? ['identity', 'leaderboards', 'external-links'],
    player: { id: 'p1' as string | null, handle: null as string | null, signedIn: false },
  };
  const playerListeners = new Set<(p: { id: string | null; handle: string | null; signedIn: boolean }) => void>();
  const muteListeners = new Set<(m: boolean) => void>();
  const pauseListeners = new Set<(p: boolean) => void>();
  let avatarReads = 0;
  const calls = { init: [] as unknown[], ready: 0, track: [] as Array<[string, unknown]>, dispose: 0, signIn: 0, openLink: [] as string[], board: [] as Array<[string, string, unknown]>, stats: 0 };
  const results: { track: R; signIn: R; openLink: R; board: Record<string, unknown>; stats: unknown } = {
    track: { ok: true },
    signIn: { ok: true },
    openLink: { ok: true },
    board: {
      submitRun: { ok: true, value: { score: 10, state: 'ok', best: true, preview: false, ignored: [] } },
      top: { ok: true, value: { entries: [], total: 0, sort: 'score', filter: {}, shape: null } },
      me: { ok: true, value: null },
      around: { ok: true, value: { entries: [], total: 0, sort: 'score', filter: {}, shape: null } },
    },
    stats: { ok: true, value: { boards: [], preview: false } },
  };
  const boardCall = (key: string, name: string, arg: unknown) => { calls.board.push([key, name, arg]); return Promise.resolve(results.board[name]); };

  const sdk: SdkLike & { avatar?: unknown } = {
    init: (o) => {
      calls.init.push(o);
      return init.initImpl ? init.initImpl() : Promise.resolve({});
    },
    ready: () => { calls.ready++; },
    get env() { return { connected: state.connected, preview: false, capabilities: state.caps }; },
    player: {
      get id() { return state.player.id; },
      get handle() { return state.player.handle; },
      get signedIn() { return state.player.signedIn; },
      // the service must never read this: the avatar recipe is not held in this layer
      get avatar() { avatarReads++; return { seed: 1, palette: 'x', look: 'secret' }; },
      onChange(l: (p: { id: string | null; handle: string | null; signedIn: boolean }) => void) { playerListeners.add(l); l({ ...state.player }); return () => playerListeners.delete(l); },
      requestSignIn: () => { calls.signIn++; return results.signIn; },
      stats: () => { calls.stats++; return Promise.resolve(results.stats); },
    } as unknown as SdkLike['player'],
    leaderboard: (key: string) => ({
      submitRun: (run: unknown) => boardCall(key, 'submitRun', run),
      top: (o: unknown) => boardCall(key, 'top', o),
      me: (o: unknown) => boardCall(key, 'me', o),
      around: (o: unknown) => boardCall(key, 'around', o),
    }) as never,
    audio: { onHostMute(l) { muteListeners.add(l); l(false); return () => muteListeners.delete(l); } },
    onPause(l) { pauseListeners.add(l); l(false); return () => pauseListeners.delete(l); },
    invite: { code: 'ABCD2345', link: (c) => `https://opengame.io/g/x?join=${c}` },
    track: (n, p) => { calls.track.push([n, p]); return results.track; },
    openLink: async (u) => { calls.openLink.push(u); return results.openLink; },
    dispose: () => { calls.dispose++; },
  };
  return {
    sdk,
    state,
    calls,
    results,
    avatarReads: () => avatarReads,
    setPlayer: (p: Partial<typeof state.player>) => {
      state.player = { ...state.player, ...p };
      for (const l of [...playerListeners]) l({ ...state.player });
    },
    emitMute: (m: boolean) => { for (const l of [...muteListeners]) l(m); },
    emitPause: (p: boolean) => { for (const l of [...pauseListeners]) l(p); },
    listenerCounts: () => ({ player: playerListeners.size, mute: muteListeners.size, pause: pauseListeners.size }),
  };
}

let svc: OgService;
afterEach(() => { svc?.dispose(); vi.useRealTimers(); });

describe('boot never waits on init (R1)', () => {
  it('start() returns while init is still pending, and the mode stays "starting"', async () => {
    const m = mockSdk({ initImpl: () => new Promise(() => { /* never answers */ }) });
    svc = createOgService(m.sdk);
    let settled = false;
    void svc.start().then(() => { settled = true; });
    await Promise.resolve();
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(svc.mode).toBe('starting');
    expect(m.calls.init.length).toBe(1);
  });

  it('start() is idempotent: init runs once', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    const a = svc.start();
    const b = svc.start();
    expect(a).toBe(b);
    await a;
    expect(m.calls.init.length).toBe(1);
    expect(m.listenerCounts()).toEqual({ player: 1, mute: 1, pause: 1 });
  });
});

describe('ready (R2)', () => {
  it('is sent once, even when called many times and before init finishes', async () => {
    const m = mockSdk({ initImpl: () => new Promise(() => {}) });
    svc = createOgService(m.sdk);
    void svc.start();
    svc.ready();
    svc.ready();
    svc.ready();
    expect(m.calls.ready).toBe(1);
  });

  it('is safe if the SDK throws', () => {
    const m = mockSdk();
    m.sdk.ready = () => { throw new Error('boom'); };
    svc = createOgService(m.sdk);
    expect(() => svc.ready()).not.toThrow();
  });
});

describe('modes and offline (R3, R4)', () => {
  it('hosted when the page is connected', async () => {
    const m = mockSdk({ connected: true });
    svc = createOgService(m.sdk);
    expect(await svc.start()).toBe('hosted');
  });

  it('local when not connected but the mock offers features', async () => {
    const m = mockSdk({ connected: false, caps: ['identity', 'leaderboards'] });
    svc = createOgService(m.sdk);
    expect(await svc.start()).toBe('local');
    expect(svc.has('leaderboards')).toBe(true);
  });

  it('offline when nothing is offered (plain server, other host)', async () => {
    const m = mockSdk({ connected: false, caps: [] });
    svc = createOgService(m.sdk);
    expect(await svc.start()).toBe('offline');
    expect(svc.has('leaderboards')).toBe(false);
  });

  it('offline when init rejects', async () => {
    const m = mockSdk({ initImpl: () => Promise.reject(new Error('nope')) });
    svc = createOgService(m.sdk);
    expect(await svc.start()).toBe('offline');
  });

  it('offline when init throws synchronously', async () => {
    const m = mockSdk();
    m.sdk.init = () => { throw new Error('sync'); };
    svc = createOgService(m.sdk);
    expect(await svc.start()).toBe('offline');
  });

  it('goes offline after the timeout, and leaves offline if init answers late', async () => {
    vi.useFakeTimers();
    let release: () => void = () => {};
    const m = mockSdk({ initImpl: () => new Promise((res) => { release = () => res({}); }) });
    svc = createOgService(m.sdk);
    const seen: string[] = [];
    svc.onModeChange((x) => seen.push(x));
    const p = svc.start();
    await vi.advanceTimersByTimeAsync(INIT_TIMEOUT_MS - 1);
    expect(svc.mode).toBe('starting');
    await vi.advanceTimersByTimeAsync(2);
    expect(svc.mode).toBe('offline');
    release();
    await p;
    expect(svc.mode).toBe('hosted');
    expect(seen).toEqual(['offline', 'hosted']);
  });

  it('features answer unavailable in offline mode without calling the SDK', async () => {
    const m = mockSdk({ connected: false, caps: [] });
    svc = createOgService(m.sdk);
    await svc.start();
    const t = svc.track('run_start', { mode: 'standard' });
    expect(t.ok).toBe(false);
    expect(svc.requestSignIn().ok).toBe(false);
    expect((await svc.openLink('https://example.com')).ok).toBe(false);
    expect(svc.invite.code()).toBeNull();
    expect(svc.invite.link('ABCD2345')).toBeNull();
    expect(m.calls.track.length).toBe(0);
    expect(m.calls.signIn).toBe(0);
    expect(m.calls.openLink.length).toBe(0);
  });
});

describe('capabilities (R5)', () => {
  it('has() reflects what the page offers', async () => {
    const m = mockSdk({ caps: ['leaderboards'] });
    svc = createOgService(m.sdk);
    await svc.start();
    expect(svc.capabilities).toEqual(['leaderboards']);
    expect(svc.has('leaderboards')).toBe(true);
    expect(svc.has('avatar')).toBe(false);
  });

  it('sign-in and links are refused locally when the capability is missing', async () => {
    const m = mockSdk({ caps: ['leaderboards'] });
    svc = createOgService(m.sdk);
    await svc.start();
    expect(svc.requestSignIn()).toMatchObject({ ok: false, error: 'unavailable' });
    expect(await svc.openLink('https://example.com')).toMatchObject({ ok: false, error: 'unavailable' });
    expect(m.calls.signIn).toBe(0);
    expect(m.calls.openLink.length).toBe(0);
  });

  it('sign-in and links reach the SDK when offered', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    expect(svc.requestSignIn().ok).toBe(true);
    expect((await svc.openLink('https://example.com')).ok).toBe(true);
    expect(m.calls.openLink).toEqual(['https://example.com']);
  });

  it('maps an SDK refusal to a plain message, and survives a rejected link', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    m.results.signIn = { ok: false, error: 'unavailable' };
    expect(svc.requestSignIn()).toMatchObject({ ok: false, error: 'unavailable', message: 'That is not available here. Keep playing.' });
    m.sdk.openLink = () => Promise.reject(new Error('x'));
    const r = await svc.openLink('https://example.com');
    expect(r.ok).toBe(false);
  });
});

describe('player (R6, R7)', () => {
  it('starts as the SDK reports and calls a new listener at once', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const seen: unknown[] = [];
    svc.onPlayerChange((p) => seen.push(p));
    expect(seen).toEqual([{ id: 'p1', handle: null, signedIn: false }]);
  });

  it('re-reads the player when a guest signs in and the id changes', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const seen: Array<{ id: string | null; handle: string | null }> = [];
    svc.onPlayerChange((p) => seen.push({ id: p.id, handle: p.handle }));
    m.setPlayer({ id: 'acct9', handle: 'kai', signedIn: true });
    expect(svc.player()).toEqual({ id: 'acct9', handle: 'kai', signedIn: true });
    expect(seen.at(-1)).toEqual({ id: 'acct9', handle: 'kai' });
    m.setPlayer({ id: null, handle: null, signedIn: false });
    expect(svc.player().signedIn).toBe(false);
  });

  it('stops calling a listener after it unsubscribes', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const fn = vi.fn();
    const off = svc.onPlayerChange(fn);
    off();
    fn.mockClear();
    m.setPlayer({ id: 'z' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('never reads or exposes the avatar recipe', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    m.setPlayer({ id: 'a', handle: 'b', signedIn: true });
    expect(Object.keys(svc.player()).sort()).toEqual(['handle', 'id', 'signedIn']);
    expect(JSON.stringify(svc.player())).not.toContain('secret');
    expect(m.avatarReads()).toBe(0);
  });

  it('falls back to a guest if the SDK throws while reading the player', async () => {
    const m = mockSdk();
    Object.defineProperty(m.sdk.player, 'id', { get() { throw new Error('x'); } });
    svc = createOgService(m.sdk);
    await svc.start();
    expect(svc.player()).toEqual({ id: null, handle: null, signedIn: false });
  });

  it('keeps going when one listener throws', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const good = vi.fn();
    svc.onPlayerChange(() => { throw new Error('bad listener'); });
    svc.onPlayerChange(good);
    good.mockClear();
    expect(() => m.setPlayer({ id: 'q' })).not.toThrow();
    expect(good).toHaveBeenCalledTimes(1);
  });
});

describe('host mute and pause (R9, R10)', () => {
  it('reports the current mute state at once, then each change', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const seen: boolean[] = [];
    svc.onHostMute((x) => seen.push(x));
    m.emitMute(true);
    m.emitMute(false);
    expect(seen).toEqual([false, true, false]);
  });

  it('a late listener learns the current mute state', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    m.emitMute(true);
    const seen: boolean[] = [];
    svc.onHostMute((x) => seen.push(x));
    expect(seen).toEqual([true]);
  });

  it('reports host pause and resume', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const seen: boolean[] = [];
    svc.onHostPause((x) => seen.push(x));
    m.emitPause(true);
    m.emitPause(false);
    expect(seen).toEqual([false, true, false]);
  });

  it('subscribes before init finishes, so an early mute is not lost', async () => {
    let release: () => void = () => {};
    const m = mockSdk({ initImpl: () => new Promise((res) => { release = () => res({}); }) });
    svc = createOgService(m.sdk);
    void svc.start();
    m.emitMute(true);
    const seen: boolean[] = [];
    svc.onHostMute((x) => seen.push(x));
    expect(seen).toEqual([true]);
    release();
  });
});

describe('events (R11, R12)', () => {
  it('sends an allowed event with cleaned properties', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const r = svc.track('run_end', { mode: 'standard', score: 1234, duration_ms: 90000, result: 'loss', email: 'a@b.co', nested: { a: 1 }, level: Number.NaN });
    expect(r.ok).toBe(true);
    expect(m.calls.track).toEqual([['run_end', { mode: 'standard', score: 1234, duration_ms: 90000, result: 'loss' }]]);
  });

  it('refuses a bad event name with a plain message and no SDK call', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    for (const bad of ['', 'Run', '1run', 'run-start', 'a'.repeat(49)]) {
      const r = svc.track(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toBe('invalid_event');
    }
    expect(m.calls.track.length).toBe(0);
  });

  it('turns an SDK error into a plain sentence and never throws', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    m.results.track = { ok: false, error: 'rate_limited' };
    const r = svc.track('run_start');
    expect(r).toMatchObject({ ok: false, error: 'rate_limited' });
    if (!r.ok) expect(r.message).not.toContain('rate_limited');
    m.sdk.track = () => { throw new Error('boom'); };
    expect(() => svc.track('run_start')).not.toThrow();
    expect(svc.track('run_start').ok).toBe(false);
  });

  it('cleanEventProps only ever returns allowed keys and simple finite values', () => {
    fc.assert(fc.property(fc.dictionary(fc.string(), fc.anything()), (props) => {
      const out = cleanEventProps(props);
      for (const [k, v] of Object.entries(out)) {
        expect(EVENT_PROP_KEYS).toContain(k);
        expect(['string', 'number', 'boolean']).toContain(typeof v);
        if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
        if (typeof v === 'string') expect(v.length).toBeLessThanOrEqual(120);
      }
    }));
    expect(cleanEventProps(undefined)).toEqual({});
    expect(cleanEventProps({ mode: 'x'.repeat(500) }).mode).toHaveLength(120);
  });
});

describe('boards facade (R3, R5, R8, R14)', () => {
  const run = { value: 100, stats: { kills: 3 }, tags: { mode: 'standard' } };

  it('sends a run to the named board and returns the receipt', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const r = await svc.boards.submitRun('zone_score', run);
    expect(r).toEqual({ ok: true, value: { score: 10, state: 'ok', best: true, preview: false, ignored: [] } });
    expect(m.calls.board).toEqual([['zone_score', 'submitRun', run]]);
  });

  it('passes read queries through for top, me and around, and reads player stats', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    const q = { sort: 'time', filter: { mode: 'daily' }, limit: 100 };
    expect((await svc.boards.top('zone_score', q)).ok).toBe(true);
    expect((await svc.boards.me('zone_score', { filter: { mode: 'daily' } })).ok).toBe(true);
    expect((await svc.boards.around('zone_score', { sort: 'time' })).ok).toBe(true);
    expect((await svc.boards.playerStats()).ok).toBe(true);
    expect(m.calls.board.map((c) => c[1])).toEqual(['top', 'me', 'around']);
    expect(m.calls.board[0][2]).toEqual(q);
    expect(m.calls.stats).toBe(1);
  });

  it('answers unavailable offline without calling the SDK', async () => {
    const m = mockSdk({ connected: false, caps: [] });
    svc = createOgService(m.sdk);
    await svc.start();
    for (const r of [await svc.boards.submitRun('zone_score', run), await svc.boards.top('zone_score'), await svc.boards.me('zone_score'), await svc.boards.around('zone_score'), await svc.boards.playerStats()]) {
      expect(r).toMatchObject({ ok: false, error: 'unavailable' });
    }
    expect(m.calls.board.length).toBe(0);
    expect(m.calls.stats).toBe(0);
  });

  it('answers unavailable when the page offers other features but not leaderboards', async () => {
    const m = mockSdk({ caps: ['identity'] });
    svc = createOgService(m.sdk);
    await svc.start();
    expect(await svc.boards.top('zone_score')).toMatchObject({ ok: false, error: 'unavailable' });
    expect(m.calls.board.length).toBe(0);
  });

  it('turns an SDK refusal into a plain message with no code', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    m.results.board.submitRun = { ok: false, error: 'invalid_run', reason: 'tags.mode' };
    const r = await svc.boards.submitRun('zone_score', run);
    expect(r).toMatchObject({ ok: false, error: 'invalid_run', message: 'Score not saved. Keep playing.' });
    if (!r.ok) expect(JSON.stringify(r.message)).not.toMatch(/invalid_run|tags\.mode/);
    m.results.board.top = { ok: false, error: 'rate_limited' };
    const t = await svc.boards.top('zone_score');
    expect(t.ok).toBe(false);
  });

  it('does not throw when the SDK rejects, throws, or answers with nonsense', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    m.sdk.leaderboard = () => ({ submitRun: () => Promise.reject(new Error('x')), top: () => { throw new Error('sync'); }, me: () => Promise.resolve(undefined as never), around: () => Promise.resolve(null as never) }) as never;
    expect(await svc.boards.submitRun('zone_score', run)).toMatchObject({ ok: false, error: 'invalid_response' });
    expect(await svc.boards.top('zone_score')).toMatchObject({ ok: false, error: 'invalid_response' });
    expect(await svc.boards.me('zone_score')).toMatchObject({ ok: false, error: 'invalid_response' });
    expect(await svc.boards.around('zone_score')).toMatchObject({ ok: false, error: 'invalid_response' });
  });
});

describe('invite plumbing', () => {
  it('passes the code and link through when connected', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    expect(svc.invite.code()).toBe('ABCD2345');
    expect(svc.invite.link('ABCD2345')).toBe('https://opengame.io/g/x?join=ABCD2345');
  });
});

describe('dev harness (R13)', () => {
  it('accepts only the three pretend players', () => {
    expect(readDevPlayer('?og-dev-player=signed-in')).toBe('signed-in');
    expect(readDevPlayer('?x=1&og-dev-player=guest')).toBe('guest');
    expect(readDevPlayer('?og-dev-player=no-handle')).toBe('no-handle');
    expect(readDevPlayer('?og-dev-player=admin')).toBeUndefined();
    expect(readDevPlayer('?og-dev-player=')).toBeUndefined();
    expect(readDevPlayer('')).toBeUndefined();
    expect(readDevPlayer(undefined)).toBeUndefined();
    fc.assert(fc.property(fc.string(), (s) => { readDevPlayer(s); return true; }));
  });

  it('passes the pretend player and the manifest to init', async () => {
    const m = mockSdk();
    const manifest = { title: 'YAWAZONE' };
    svc = createOgService(m.sdk, { search: '?og-dev-player=signed-in', manifest });
    await svc.start();
    expect(m.calls.init).toEqual([{ manifest, dev: { player: 'signed-in' } }]);
  });

  it('passes nothing extra when there is no pretend player', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk, { search: '?debug' });
    await svc.start();
    expect(m.calls.init).toEqual([{}]);
  });
});

describe('dispose', () => {
  beforeEach(() => { vi.useRealTimers(); });
  it('unsubscribes, disposes the SDK and ignores later calls', async () => {
    const m = mockSdk();
    svc = createOgService(m.sdk);
    await svc.start();
    svc.dispose();
    expect(m.listenerCounts()).toEqual({ player: 0, mute: 0, pause: 0 });
    expect(m.calls.dispose).toBe(1);
    svc.ready();
    expect(m.calls.ready).toBe(0);
    expect(svc.mode).toBe('offline');
    svc.dispose();
    expect(m.calls.dispose).toBe(1);
  });
});
