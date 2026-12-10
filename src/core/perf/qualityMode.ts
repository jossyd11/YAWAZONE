/**
 * Graphics mode: Auto, or a tier the player picked. Pure.
 *
 * - Auto starts on the device's default tier (low on weak devices, otherwise medium) and may step down while the
 *   player plays if the frame rate stays low. It never steps up, and it never saves what it chose.
 * - A tier the player picked is kept as it is. The game never changes it.
 * - Data saver always means low.
 */
import type { Quality } from '../../render/qualityConfig';
import { QUALITY_ORDER } from '../../render/qualityConfig';
import { defaultTier, type DeviceHints } from '../platform/qualityDefaults';

export type QualityPref = 'auto' | Quality;

/** The order of the button: Auto, High, Medium, Low, Auto. */
export const PREF_CYCLE: readonly QualityPref[] = ['auto', 'high', 'medium', 'low'];

/** What is saved. Nothing saved, or anything unknown, means Auto. */
export function parsePref(raw: string | null | undefined): QualityPref {
  return raw === 'high' || raw === 'medium' || raw === 'low' ? raw : 'auto';
}

export function nextPref(p: QualityPref): QualityPref {
  return PREF_CYCLE[(PREF_CYCLE.indexOf(p) + 1) % PREF_CYCLE.length];
}

/** The tier to start on. */
export function tierForPref(pref: QualityPref, hints: DeviceHints, dataSaver: boolean): Quality {
  if (dataSaver) return 'low';
  return pref === 'auto' ? defaultTier(hints) : pref;
}

/** Below this average frame rate (frames per second) Auto steps down one tier. */
export const LOWER_BELOW_FPS = 40;
/** Seconds of play averaged before a decision. */
export const WINDOW_SECONDS = 5;
/** Seconds ignored after a change of tier or a new run: shaders compile and targets are rebuilt then. */
export const SETTLE_SECONDS = 2;
/** Auto steps down at most this many times in one visit. */
export const MAX_LOWERINGS = 3;

/** Averages frame times over windows, after a settling period. Feed it the frame time of every frame being played. */
export class FrameWatch {
  private settle = SETTLE_SECONDS;
  private total = 0;
  private frames = 0;

  /** Starts again: the next `SETTLE_SECONDS` of frames are ignored. */
  reset(): void {
    this.settle = SETTLE_SECONDS;
    this.total = 0;
    this.frames = 0;
  }

  /** Returns the average frame time (seconds) when a window completes, otherwise null. */
  add(frameSeconds: number): number | null {
    if (!(frameSeconds > 0) || !Number.isFinite(frameSeconds)) return null;
    if (this.settle > 0) { this.settle -= frameSeconds; return null; }
    this.total += frameSeconds;
    this.frames++;
    if (this.total < WINDOW_SECONDS) return null;
    const avg = this.total / this.frames;
    this.total = 0;
    this.frames = 0;
    return avg;
  }
}

/**
 * The tier Auto should move to after a window averaging `avgFrameSeconds`, or null to stay.
 * Only Auto ever moves, only down, and only a limited number of times.
 */
export function lowerTo(pref: QualityPref, tier: Quality, avgFrameSeconds: number, lowerings: number): Quality | null {
  if (pref !== 'auto' || lowerings >= MAX_LOWERINGS) return null;
  if (!(avgFrameSeconds > 1 / LOWER_BELOW_FPS)) return null;
  const i = QUALITY_ORDER.indexOf(tier);
  return i >= 0 && i < QUALITY_ORDER.length - 1 ? QUALITY_ORDER[i + 1] : null;
}

/** After this many lost graphics contexts in one visit the game steps down a tier, whatever the player chose. */
export const LOSSES_BEFORE_DROP = 2;

/** The tier to use after the context came back for the `losses`th time (1 for the first loss). */
export function tierAfterLoss(tier: Quality, losses: number): Quality {
  if (losses < LOSSES_BEFORE_DROP) return tier;
  const i = QUALITY_ORDER.indexOf(tier);
  return i >= 0 && i < QUALITY_ORDER.length - 1 ? QUALITY_ORDER[i + 1] : tier;
}
