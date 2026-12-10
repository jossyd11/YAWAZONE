import { describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { createRadioService, type PickerLike, type RadioLike, type RadioStateLike, type StorageLike } from '../src/platform/radioService';
import { RADIO_THEME, SOUNDTRACK_KEY } from '../src/core/radio/radioRules';

function mockRadio(initial: Partial<RadioStateLike> = {}) {
  let state: RadioStateLike = { available: true, playing: false, track: null, ...initial };
  const listeners = new Set<(s: RadioStateLike) => void>();
  const pickers: Array<{ el: unknown; opts: unknown; destroyed: number }> = [];
  const calls = { play: 0 };
  let playResult: { ok: boolean; error?: string } = { ok: true };
  const radio: RadioLike = {
    get available() { return state.available; },
    get state() { return state; },
    onChange(l) { listeners.add(l); return () => listeners.delete(l); },
    play: async () => { calls.play++; return playResult; },
    mountPicker(el, opts) {
      const rec = { el, opts, destroyed: 0 };
      pickers.push(rec);
      return { destroy() { rec.destroyed++; } } as PickerLike;
    },
  };
  return {
    radio, calls, pickers,
    set: (s: Partial<RadioStateLike>) => { state = { ...state, ...s }; for (const l of [...listeners]) l(state); },
    setPlayResult: (r: { ok: boolean; error?: string }) => { playResult = r; },
    listenerCount: () => listeners.size,
  };
}
const memory = (initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } => { const data = { ...initial }; return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } }; };
const el = {} as HTMLElement;

describe('availability (R5)', () => {
  it('reports unavailable and mounts nothing when the page has no radio', () => {
    const m = mockRadio({ available: false });
    const s = createRadioService(m.radio);
    expect(s.view.available).toBe(false);
    expect(s.mountPicker(el)).toBeNull();
    expect(m.pickers).toHaveLength(0);
    expect(s.view.musicSuppressed).toBe(false);
  });
  it('shows up when the page starts offering the radio', () => {
    const m = mockRadio({ available: false });
    const s = createRadioService(m.radio);
    const seen: boolean[] = [];
    s.onView((v) => seen.push(v.available));
    m.set({ available: true });
    expect(seen).toEqual([false, true]);
  });
});

describe('the radio never starts by itself (R4)', () => {
  it('does not call play at start, on choosing OG Radio, on host mute, unmute or any state change', async () => {
    const m = mockRadio();
    const s = createRadioService(m.radio, { storage: memory({ [SOUNDTRACK_KEY]: 'radio' }) });
    s.setSoundtrack('radio');
    s.hostMuted(true);
    s.hostMuted(false);
    m.set({ playing: true });
    m.set({ playing: false });
    s.mountPicker(el);
    s.closePicker();
    expect(m.calls.play).toBe(0);
    await s.playAgain();
    expect(m.calls.play).toBe(1);
  });
});

describe('soundtrack choice (R3, R6)', () => {
  it('is Original by default and saves only the choice', () => {
    const st = memory();
    const s = createRadioService(mockRadio().radio, { storage: st });
    expect(s.view.soundtrack).toBe('original');
    s.setSoundtrack('radio');
    expect(st.data).toEqual({ [SOUNDTRACK_KEY]: 'radio' });
    s.setSoundtrack('original');
    expect(st.data).toEqual({ [SOUNDTRACK_KEY]: 'original' });
  });
  it('loads the saved choice, ignoring junk, and survives broken storage', () => {
    expect(createRadioService(mockRadio().radio, { storage: memory({ [SOUNDTRACK_KEY]: 'radio' }) }).view.soundtrack).toBe('radio');
    expect(createRadioService(mockRadio().radio, { storage: memory({ [SOUNDTRACK_KEY]: 'garbage' }) }).view.soundtrack).toBe('original');
    const broken: StorageLike = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    const s = createRadioService(mockRadio().radio, { storage: broken });
    expect(() => s.setSoundtrack('radio')).not.toThrow();
    expect(s.view.soundtrack).toBe('radio');
  });
  it('silences the game music only for OG Radio while it plays, and brings it back when it pauses', () => {
    const m = mockRadio();
    const s = createRadioService(m.radio);
    s.setSoundtrack('radio');
    expect(s.view.musicSuppressed).toBe(false); // chose it, nothing playing yet
    m.set({ playing: true });
    expect(s.view.musicSuppressed).toBe(true);
    m.set({ playing: false });
    expect(s.view.musicSuppressed).toBe(false);
    s.setSoundtrack('original');
    m.set({ playing: true });
    expect(s.view.musicSuppressed).toBe(false); // radio playing but the player prefers the Original
  });
  it('never silences the music when the radio is unavailable', () => {
    const m = mockRadio({ available: false, playing: true });
    const s = createRadioService(m.radio);
    s.setSoundtrack('radio');
    expect(s.view.musicSuppressed).toBe(false);
  });
});

describe('now playing (R8)', () => {
  it('shows the attribution while playing and nothing otherwise', () => {
    const m = mockRadio();
    const s = createRadioService(m.radio);
    expect(s.view.nowPlaying).toBeNull();
    m.set({ playing: true, track: { title: 'Cartridge Dawn', stationName: 'OG Pixel Radio', attribution: 'Cartridge Dawn, OG Pixel Radio, OpenGame' } });
    expect(s.view.nowPlaying).toBe('Cartridge Dawn, OG Pixel Radio, OpenGame');
    m.set({ playing: false });
    expect(s.view.nowPlaying).toBeNull();
  });
});

describe('host mute and Play again (R7)', () => {
  it('offers Play again after unmute when it was playing and the soundtrack is OG Radio', () => {
    const m = mockRadio({ playing: true });
    const s = createRadioService(m.radio);
    s.setSoundtrack('radio');
    s.hostMuted(true);
    m.set({ playing: false }); // the page pauses it
    expect(s.view.offerPlayAgain).toBe(false); // still muted
    s.hostMuted(false);
    expect(s.view.offerPlayAgain).toBe(true);
  });
  it('reads a pause that arrives just before the mute as "it was playing"', () => {
    let t = 1000;
    const m = mockRadio({ playing: true });
    const s = createRadioService(m.radio, { now: () => t });
    s.setSoundtrack('radio');
    m.set({ playing: false }); t += 800;
    s.hostMuted(true); s.hostMuted(false);
    expect(s.view.offerPlayAgain).toBe(true);
  });
  it('does not offer it for a pause long before the mute, or for the Original soundtrack, or if it never played', () => {
    let t = 1000;
    const m = mockRadio({ playing: true });
    const s = createRadioService(m.radio, { now: () => t });
    s.setSoundtrack('radio');
    m.set({ playing: false }); t += 60_000;
    s.hostMuted(true); s.hostMuted(false);
    expect(s.view.offerPlayAgain).toBe(false);
    const m2 = mockRadio({ playing: true });
    const s2 = createRadioService(m2.radio);
    s2.hostMuted(true); m2.set({ playing: false }); s2.hostMuted(false);
    expect(s2.view.offerPlayAgain).toBe(false); // Original soundtrack
    const m3 = mockRadio();
    const s3 = createRadioService(m3.radio);
    s3.setSoundtrack('radio'); s3.hostMuted(true); s3.hostMuted(false);
    expect(s3.view.offerPlayAgain).toBe(false);
  });
  it('clears the offer once the radio plays again', async () => {
    const m = mockRadio({ playing: true });
    const s = createRadioService(m.radio);
    s.setSoundtrack('radio'); s.hostMuted(true); m.set({ playing: false }); s.hostMuted(false);
    expect(s.view.offerPlayAgain).toBe(true);
    expect((await s.playAgain()).ok).toBe(true);
    m.set({ playing: true });
    expect(s.view.offerPlayAgain).toBe(false);
  });
  it('keeps the offer and shows a plain sentence when the page refuses (muted, gesture_required)', async () => {
    const m = mockRadio({ playing: true });
    const s = createRadioService(m.radio);
    s.setSoundtrack('radio'); s.hostMuted(true); m.set({ playing: false }); s.hostMuted(false);
    for (const error of ['muted', 'gesture_required', 'busy', 'timeout']) {
      m.setPlayResult({ ok: false, error });
      const r = await s.playAgain();
      expect(r).toMatchObject({ ok: false, error });
      if (!r.ok && error.includes('_')) expect(r.message).not.toContain(error);
      expect(s.view.message).toBe(r.ok ? null : r.message);
      expect(s.view.message).not.toMatch(/_/);
      expect(s.view.offerPlayAgain).toBe(true);
    }
  });
  it('answers unavailable without calling the radio when it is not offered', async () => {
    const m = mockRadio({ available: false });
    const s = createRadioService(m.radio);
    expect(await s.playAgain()).toMatchObject({ ok: false, error: 'unavailable' });
    expect(m.calls.play).toBe(0);
  });
  it('survives a radio that throws', async () => {
    const m = mockRadio();
    m.radio.play = () => Promise.reject(new Error('x'));
    const r = await createRadioService(m.radio).playAgain();
    expect(r.ok).toBe(false);
  });
});

describe('picker lifecycle (R1, R2)', () => {
  it('mounts with the YAWAZONE theme and the title Music', () => {
    const m = mockRadio();
    createRadioService(m.radio).mountPicker(el);
    expect(m.pickers[0].opts).toEqual({ theme: RADIO_THEME, title: 'Music' });
  });
  it('destroys the picker on close, once, and mounts a fresh one next time', () => {
    const m = mockRadio();
    const s = createRadioService(m.radio);
    s.mountPicker(el);
    s.closePicker();
    s.closePicker();
    expect(m.pickers[0].destroyed).toBe(1);
    s.mountPicker(el);
    expect(m.pickers).toHaveLength(2);
    expect(m.pickers[1].destroyed).toBe(0);
  });
  it('replaces a live picker instead of stacking two', () => {
    const m = mockRadio();
    const s = createRadioService(m.radio);
    s.mountPicker(el); s.mountPicker(el);
    expect(m.pickers.map((p) => p.destroyed)).toEqual([1, 0]);
  });
  it('destroys the picker when the page stops offering the radio', () => {
    const m = mockRadio();
    const s = createRadioService(m.radio);
    s.mountPicker(el);
    m.set({ available: false });
    expect(m.pickers[0].destroyed).toBe(1);
  });
  it('survives a picker that throws on mount or destroy', () => {
    const m = mockRadio();
    m.radio.mountPicker = () => { throw new Error('x'); };
    const s = createRadioService(m.radio);
    expect(s.mountPicker(el)).toBeNull();
    expect(s.view.message).toBe('Something went wrong. Keep playing.');
    const m2 = mockRadio();
    m2.radio.mountPicker = () => ({ destroy() { throw new Error('x'); } });
    const s2 = createRadioService(m2.radio);
    s2.mountPicker(el);
    expect(() => s2.closePicker()).not.toThrow();
  });
});

describe('dispose', () => {
  it('unsubscribes, destroys the picker and ignores later changes', () => {
    const m = mockRadio();
    const s = createRadioService(m.radio);
    s.mountPicker(el);
    const fn = vi.fn();
    s.onView(fn); fn.mockClear();
    s.dispose();
    expect(m.listenerCount()).toBe(0);
    expect(m.pickers[0].destroyed).toBe(1);
    m.set({ playing: true });
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('property: the view is always consistent', () => {
  it('suppression implies OG Radio, available and playing; a now-playing line implies playing', () => {
    const ev = fc.constantFrom('play', 'pause', 'unavail', 'avail', 'mute', 'unmute', 'radio', 'original');
    fc.assert(fc.property(fc.array(ev, { maxLength: 40 }), (events) => {
      const m = mockRadio({ playing: false });
      const s = createRadioService(m.radio);
      for (const e of events) {
        if (e === 'play') m.set({ playing: true, track: { attribution: 'x' } });
        else if (e === 'pause') m.set({ playing: false });
        else if (e === 'unavail') m.set({ available: false });
        else if (e === 'avail') m.set({ available: true });
        else if (e === 'mute') s.hostMuted(true);
        else if (e === 'unmute') s.hostMuted(false);
        else s.setSoundtrack(e as 'radio' | 'original');
        const v = s.view;
        if (v.musicSuppressed && !(v.soundtrack === 'radio' && v.available && v.playing)) return false;
        if (v.nowPlaying && !v.playing) return false;
        if (v.offerPlayAgain && (v.soundtrack !== 'radio' || !v.available || v.playing)) return false;
      }
      return m.calls.play === 0;
    }));
  });
});
