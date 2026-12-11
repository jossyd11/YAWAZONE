/**
 * Which shell the game runs in, and what the Android back button does. Pure, so both are tested
 * without a device.
 *
 * - `web`: the normal browser build (Netlify, GitHub Pages).
 * - `app`: the Capacitor Android app (native), or the web build opened with `?src=app` (for
 *   testing the app-shell behaviour in a browser).
 */
export type Platform = 'web' | 'app';

export interface PlatformHints {
  /** `location.search`. */
  search: string;
  /** Running inside the Capacitor native shell (`Capacitor.isNativePlatform()`). */
  native: boolean;
}

export interface PlatformInfo {
  platform: Platform;
  native: boolean;
  /** What decided it: the native shell, the `?src=` query, or neither. */
  source: 'native' | 'query' | 'default';
}

export const APP_SHELL_SRC = 'app';

export function detectPlatform(h: PlatformHints): PlatformInfo {
  if (h.native) return { platform: 'app', native: true, source: 'native' };
  let src = '';
  try {
    src = (new URLSearchParams(h.search).get('src') ?? '').trim().toLowerCase();
  } catch {
    src = '';
  }
  if (src === APP_SHELL_SRC) return { platform: 'app', native: false, source: 'query' };
  return { platform: 'web', native: false, source: 'default' };
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'ended';

/**
 * What one press of the back button does:
 * - `close-overlay`: a panel or page is open over the game, so close it;
 * - `pause`: mid-run, open the pause menu;
 * - `stay`: already paused, keep the menu up (back never quits a run);
 * - `confirm-exit`: on the title or results screen, say "press back again to exit";
 * - `exit`: a second press within the confirm window, on the native shell only.
 * Back never exits silently: leaving always takes two presses with a visible prompt between.
 */
export type BackAction = 'close-overlay' | 'pause' | 'stay' | 'confirm-exit' | 'exit';

/** How long the "press back again to exit" prompt stays armed (ms). */
export const BACK_EXIT_WINDOW_MS = 2000;

export interface BackState {
  phase: GamePhase;
  overlayOpen: boolean;
  /** When the exit prompt was last shown (ms, same clock as `now`), or null. */
  exitArmedAt: number | null;
  now: number;
  /** Only the native shell can close the app; a browser tab just shows the prompt. */
  canExit: boolean;
}

export function backAction(s: BackState): BackAction {
  if (s.overlayOpen) return 'close-overlay';
  if (s.phase === 'playing') return 'pause';
  if (s.phase === 'paused') return 'stay';
  const armed = s.exitArmedAt !== null && s.now - s.exitArmedAt >= 0 && s.now - s.exitArmedAt <= BACK_EXIT_WINDOW_MS;
  return armed && s.canExit ? 'exit' : 'confirm-exit';
}
