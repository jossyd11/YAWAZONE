/**
 * The game's new local settings and progress, in one versioned save. Pure: storage is passed in.
 *
 * - Reading never throws. Bad JSON, an over-long string, the wrong shape or an unknown version gives the defaults,
 *   and known fields are kept and clamped.
 * - Only the fields below are ever kept or written. Anything else in the stored object (including anything that
 *   looks like an OG recipe) is dropped on read, so it cannot be written back.
 * - `MIGRATIONS` upgrades an older save one version at a time. Version 2 (slice C) added `progress`.
 *
 * The older single-key settings (`chagy.quality`, `chagy.muted`, `chagy.flash` and so on) are separate and unchanged.
 */
import { sanitizeBindings, type Bindings } from '../input/keymap';
import { defaultProgress, sanitizeProgress, type Progress } from '../meta/progress';

export const PROFILE_KEY = 'chagy.profile';
export const PROFILE_VERSION = 2;
/** A save longer than this is not ours. */
const MAX_CHARS = 20_000;

export interface Volume {
  master: number;
  music: number;
  sfx: number;
}

export interface Profile {
  v: typeof PROFILE_VERSION;
  /** Multipliers on the game's own mix, 0 to 1. 1 is how the game sounded before volume existed. */
  volume: Volume;
  /** Screen shake: true on, false off, null follows the operating system's reduced-motion setting. */
  shake: boolean | null;
  keys: Bindings;
  /** The first-run tutorial was finished or skipped. */
  tutorialDone: boolean;
  /** Coins, the mission board, owned and equipped items (slice C). Added in version 2. */
  progress: Progress;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function defaultProfile(): Profile {
  return { v: PROFILE_VERSION, volume: { master: 1, music: 1, sfx: 1 }, shake: null, keys: sanitizeBindings(null), tutorialDone: false, progress: defaultProgress() };
}

function level(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

type Raw = Record<string, unknown>;

/** Each entry upgrades a save from version N to N + 1. */
const MIGRATIONS: Record<number, (o: Raw) => Raw> = {
  // 0 is a save with no version (anything written before the profile existed): the fields have the same meaning
  0: (o) => ({ ...o, v: 1 }),
  // 1 to 2: `progress` is new; a version 1 save has none, and the reader gives it the defaults
  1: (o) => ({ ...o, v: 2 }),
};

function migrate(o: Raw): Raw {
  let cur = o;
  let v = typeof cur.v === 'number' && Number.isInteger(cur.v) && cur.v >= 0 ? cur.v : 0;
  while (v < PROFILE_VERSION && MIGRATIONS[v]) {
    cur = MIGRATIONS[v](cur);
    v = typeof cur.v === 'number' ? cur.v : v + 1;
  }
  return cur;
}

/** The profile a stored value stands for. Never throws. */
export function parseProfile(raw: unknown): Profile {
  const d = defaultProfile();
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_CHARS) return d;
    try { obj = JSON.parse(raw); } catch { return d; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return d;
  const o = migrate(obj as Raw);
  const vol = o.volume && typeof o.volume === 'object' ? (o.volume as Raw) : {};
  return {
    v: PROFILE_VERSION,
    volume: { master: level(vol.master, d.volume.master), music: level(vol.music, d.volume.music), sfx: level(vol.sfx, d.volume.sfx) },
    shake: typeof o.shake === 'boolean' ? o.shake : null,
    keys: sanitizeBindings(o.keys),
    tutorialDone: o.tutorialDone === true,
    progress: sanitizeProgress(o.progress),
  };
}

export function serializeProfile(p: Profile): string {
  // build the object again from known fields, so nothing else can ride along
  return JSON.stringify({ v: PROFILE_VERSION, volume: { master: p.volume.master, music: p.volume.music, sfx: p.volume.sfx }, shake: p.shake, keys: p.keys, tutorialDone: p.tutorialDone, progress: p.progress });
}

export function loadProfile(storage: StorageLike | null): Profile {
  try { return parseProfile(storage?.getItem(PROFILE_KEY) ?? null); } catch { return defaultProfile(); }
}

/** Saves the profile. Returns false if storage refused (the settings then last for this visit). */
export function saveProfile(storage: StorageLike | null, p: Profile): boolean {
  try {
    if (!storage) return false;
    storage.setItem(PROFILE_KEY, serializeProfile(parseProfile(serializeProfile(p)))); // always writes a clean, valid profile
    return true;
  } catch {
    return false;
  }
}

/** Whether screen shake is on, given the profile and the operating system's reduced-motion setting. */
export function shakeEnabled(p: Pick<Profile, 'shake'>, osReducedMotion: boolean): boolean {
  return p.shake === null ? !osReducedMotion : p.shake;
}
