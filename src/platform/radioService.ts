/**
 * OG Radio for the game, written against a radio-shaped object so tests can pass a mock.
 * `src/platform/og.ts` builds the real one from the SDK; no other file imports the SDK.
 *
 * Hard rule: this file never starts the radio by itself. The only call to `play()` is `playAgain()`, which the
 * UI calls from the player's click. Everything else only listens, mounts the SDK's picker (which has its own
 * buttons) and decides when the game's own music should be quiet.
 */
import { friendlyMessage } from '../core/platform/ogMessages';
import { musicSuppressed, nowPlayingLine, parseSoundtrack, RADIO_THEME, shouldOfferPlayAgain, SOUNDTRACK_KEY, type Soundtrack, type TrackLike } from '../core/radio/radioRules';

export interface RadioStateLike {
  readonly available: boolean;
  readonly playing: boolean;
  readonly track: TrackLike | null;
}

export interface PickerLike {
  destroy(): void;
}

/** The part of the SDK's `radio` this layer uses. The real `radio` satisfies it. */
export interface RadioLike {
  readonly available: boolean;
  readonly state: RadioStateLike;
  onChange(listener: (state: RadioStateLike) => void): () => void;
  play(): Promise<{ ok: boolean; error?: string }>;
  mountPicker(element: HTMLElement, options?: { theme?: unknown; title?: string }): PickerLike;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RadioView {
  /** The page offers the radio. False outside OpenGame, in `opengame dev` and offline. */
  available: boolean;
  soundtrack: Soundtrack;
  playing: boolean;
  /** The now-playing line, or null. */
  nowPlaying: string | null;
  /** The game's own music should be silent. */
  musicSuppressed: boolean;
  /** Show "Play again": the radio was playing when the page muted the game and is not now. */
  offerPlayAgain: boolean;
  /** A short plain sentence about the last failed call, or null. */
  message: string | null;
}

export type RadioResult = { ok: true } | { ok: false; error: string; message: string };

export interface RadioService {
  readonly view: RadioView;
  /** Calls `fn` now and on every change. */
  onView(fn: (v: RadioView) => void): () => void;
  /** The player's choice. Starts nothing. */
  setSoundtrack(s: Soundtrack): void;
  /** From `og.audio.onHostMute`. */
  hostMuted(muted: boolean): void;
  /** Starts the radio again. Call it only from the player's click or key press. */
  playAgain(): Promise<RadioResult>;
  /** Draws the SDK's picker into `element`, replacing any earlier one. Null when the radio is unavailable. */
  mountPicker(element: HTMLElement): PickerLike | null;
  /** Destroys the picker, if one is live. */
  closePicker(): void;
  dispose(): void;
}

export interface RadioServiceOptions {
  storage?: StorageLike | null;
  /** Clock in ms (tests). */
  now?: () => number;
}

/** A pause this soon before the host mute is read as "it was playing" (the page may report the pause first). */
const PAUSE_BEFORE_MUTE_MS = 2500;

export function createRadioService(radio: RadioLike, options: RadioServiceOptions = {}): RadioService {
  const now = options.now ?? (() => Date.now());
  const storage = options.storage ?? null;

  const readSaved = (): Soundtrack => {
    try { return parseSoundtrack(storage?.getItem(SOUNDTRACK_KEY)); } catch { return 'original'; }
  };

  let soundtrack = readSaved();
  let state: RadioStateLike = safeState();
  let hostMute = false;
  let wasPlayingBeforeMute = false;
  let stoppedAt: number | null = null;
  let message: string | null = null;
  let picker: PickerLike | null = null;
  let disposed = false;
  const listeners = new Set<(v: RadioView) => void>();

  function safeState(): RadioStateLike {
    try { return radio.state; } catch { return { available: false, playing: false, track: null }; }
  }

  function compute(): RadioView {
    const available = !!state.available;
    const playing = available && !!state.playing;
    return {
      available,
      soundtrack,
      playing,
      nowPlaying: playing ? nowPlayingLine(state.track) : null,
      musicSuppressed: musicSuppressed(soundtrack, available, playing),
      offerPlayAgain: shouldOfferPlayAgain({ soundtrack, available, wasPlayingBeforeMute, hostMuted: hostMute, playing }),
      message,
    };
  }

  let view = compute();

  function publish(): void {
    view = compute();
    for (const fn of [...listeners]) {
      try { fn(view); } catch { /* a listener's bug must not break the others */ }
    }
  }

  const off = radio.onChange((next) => {
    if (disposed) return;
    const wasPlaying = !!state.playing;
    state = next;
    if (wasPlaying && !next.playing) stoppedAt = now();
    if (next.playing) { stoppedAt = null; wasPlayingBeforeMute = false; message = null; }
    // the radio went away (left OpenGame, page stopped offering it): remove the picker
    if (!next.available) service.closePicker();
    publish();
  });

  const service: RadioService = {
    get view() { return view; },
    onView(fn) {
      listeners.add(fn);
      try { fn(view); } catch { /* ignore */ }
      return () => { listeners.delete(fn); };
    },
    setSoundtrack(s) {
      soundtrack = parseSoundtrack(s);
      try { storage?.setItem(SOUNDTRACK_KEY, soundtrack); } catch { /* storage unavailable: the choice lasts for this visit */ }
      if (soundtrack !== 'radio') wasPlayingBeforeMute = false;
      publish();
    },
    hostMuted(muted) {
      hostMute = !!muted;
      if (hostMute) {
        const pausedJustBefore = stoppedAt !== null && now() - stoppedAt <= PAUSE_BEFORE_MUTE_MS;
        wasPlayingBeforeMute = !!state.playing || pausedJustBefore;
      }
      publish();
    },
    async playAgain() {
      if (!view.available) return { ok: false, error: 'unavailable', message: friendlyMessage('unavailable') };
      try {
        const r = await radio.play();
        if (r && r.ok) {
          message = null;
          publish();
          return { ok: true };
        }
        const error = r && typeof r.error === 'string' ? r.error : 'invalid_response';
        message = friendlyMessage(error);
        publish();
        return { ok: false, error, message };
      } catch {
        message = friendlyMessage('invalid_response');
        publish();
        return { ok: false, error: 'invalid_response', message };
      }
    },
    mountPicker(element) {
      service.closePicker();
      if (!view.available) return null;
      try {
        picker = radio.mountPicker(element, { theme: RADIO_THEME, title: 'Music' });
      } catch {
        picker = null;
        message = friendlyMessage('invalid_response');
        publish();
      }
      return picker;
    },
    closePicker() {
      const p = picker;
      picker = null;
      if (!p) return;
      try { p.destroy(); } catch { /* already gone */ }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      service.closePicker();
      off();
      listeners.clear();
    },
  };
  return service;
}
