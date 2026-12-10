/**
 * What a finished run becomes on the OpenGame boards declared in `opengame.json`.
 * Pure: no imports, no DOM. A test (tests/leaderboardManifest.test.ts) keeps these ranges equal to
 * the manifest, because a run outside a range is `clamped` and a clamped run does not appear on the board.
 */

export const RUN_BOARD = 'zone_score';
export const CAREER_BOARD = 'career';

/** Score range of the run board. The maximum was approved by the owner on 2026-12-10. */
export const SCORE_MIN = 0;
export const SCORE_MAX = 1_000_000;

/** Column key to [min, max]. The time maximum (2 h) was approved by the owner on 2026-12-10. */
export const STAT_RANGES = {
  kills: [0, 5000],
  tier: [0, 4],
  flow: [0, 1000],
  freed: [0, 99],
  time: [0, 7200],
} as const satisfies Record<string, readonly [number, number]>;

export type StatKey = keyof typeof STAT_RANGES;

export type RunMode = 'standard' | 'daily' | 'challenge';
export const RUN_MODES: readonly RunMode[] = ['standard', 'daily', 'challenge'];

/** XP needed for one level. A game rule that can change without touching the stored XP. */
export const XP_PER_LEVEL = 5000;

/** What the game knows when a run ends. */
export interface FinishedRun {
  score: number;
  kills: number;
  tier: number;
  flow: number;
  freed: number;
  durationMs: number;
  mode: RunMode;
}

/** What is sent to `og.leaderboard('zone_score').submitRun`. */
export interface RunSubmission {
  value: number;
  stats: Record<StatKey, number>;
  tags: { mode: RunMode };
  meta: { mode: RunMode; duration_ms: number };
}

/** A finite number, floored, held inside [lo, hi]. Anything that is not finite becomes `lo`. */
export function clampInt(v: unknown, lo: number, hi: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : lo;
  return Math.min(hi, Math.max(lo, n));
}

/**
 * The submission for a finished run, or null when there is nothing to rank (score 0 or less, or not a number).
 * Every number is clamped here, so the platform never has to clamp it.
 */
export function buildRun(run: FinishedRun): RunSubmission | null {
  if (typeof run.score !== 'number' || !Number.isFinite(run.score)) return null;
  // judged after flooring: a score of 0.5 is a 0-point run, and there is nothing to rank
  const value = clampInt(run.score, SCORE_MIN, SCORE_MAX);
  if (value <= 0) return null;
  const mode: RunMode = RUN_MODES.includes(run.mode) ? run.mode : 'standard';
  const seconds = clampInt(Math.round((Number.isFinite(run.durationMs) ? run.durationMs : 0) / 1000), ...STAT_RANGES.time);
  return {
    value,
    stats: {
      kills: clampInt(run.kills, ...STAT_RANGES.kills),
      tier: clampInt(run.tier, ...STAT_RANGES.tier),
      flow: clampInt(run.flow, ...STAT_RANGES.flow),
      freed: clampInt(run.freed, ...STAT_RANGES.freed),
      time: seconds,
    },
    tags: { mode },
    meta: { mode, duration_ms: seconds * 1000 },
  };
}

export interface LevelInfo {
  level: number;
  xp: number;
  /** XP earned inside the current level. */
  into: number;
  /** XP still needed for the next level. */
  toNext: number;
}

/** `level = floor(xp / XP_PER_LEVEL) + 1`. Bad input reads as 0 XP. */
export function levelInfo(xp: unknown): LevelInfo {
  const x = typeof xp === 'number' && Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  const into = x % XP_PER_LEVEL;
  return { level: Math.floor(x / XP_PER_LEVEL) + 1, xp: x, into, toNext: XP_PER_LEVEL - into };
}

/** The line under the title: `LEVEL 3 · 12,450 XP · 2,550 TO NEXT`. */
export function levelLabel(info: LevelInfo): string {
  const n = (v: number) => v.toLocaleString('en-US');
  return `LEVEL ${info.level} \u00b7 ${n(info.xp)} XP \u00b7 ${n(info.toNext)} TO NEXT`;
}
