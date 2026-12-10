/**
 * The persistent mission board: three long goals that carry across runs and visits. Pure.
 *
 * - Each slot counts toward its goal from the result of every finished run.
 * - Finishing a slot pays its reward once (coins, and sometimes a cosmetic) and refills the slot with a new goal.
 * - Refills come from a seeded draw on the board's own counter (`gen`), so they do not depend on the clock or the run.
 */
import { Rng } from '../rng';

/** What the board learns from one finished run. */
export interface RunResult {
  kills: number;
  tier: number;
  won: boolean;
  freed: number;
  /** Run missions completed this run (slice B). */
  missionsDone: number;
  /** Upgrades picked during the run (not counting a starting loadout). */
  upgradesPicked: number;
  score: number;
  seconds: number;
}

export interface BoardTemplate {
  readonly id: string;
  readonly label: string;
  readonly goal: number;
  readonly coins: number;
  /** A shop item this goal unlocks for free. */
  readonly unlock?: string;
  readonly gain: (r: RunResult) => number;
}

export const BOARD_POOL: readonly BoardTemplate[] = [
  { id: 'slayer', label: 'DEFEAT 150 HOSTILES', goal: 150, coins: 100, gain: (r) => r.kills },
  { id: 'victor', label: 'WIN 2 RUNS BY SILENCING MARU', goal: 2, coins: 150, unlock: 'trail-amber', gain: (r) => (r.won ? 1 : 0) },
  { id: 'climber', label: 'REACH TIER 4 IN 3 RUNS', goal: 3, coins: 120, gain: (r) => (r.tier >= 4 ? 1 : 0) },
  { id: 'rescuer', label: 'FREE 8 SQUIRRELS', goal: 8, coins: 110, gain: (r) => r.freed },
  { id: 'regular', label: 'FINISH 5 RUNS', goal: 5, coins: 60, gain: (r) => (r.seconds >= 20 ? 1 : 0) },
  { id: 'tactician', label: 'PICK 12 UPGRADES', goal: 12, coins: 90, unlock: 'xhair-lime', gain: (r) => r.upgradesPicked },
  { id: 'taskmaster', label: 'COMPLETE 9 RUN MISSIONS', goal: 9, coins: 120, gain: (r) => r.missionsDone },
  { id: 'highroller', label: 'SCORE 25,000 IN ONE RUN', goal: 1, coins: 130, unlock: 'trail-magenta', gain: (r) => (r.score >= 25_000 ? 1 : 0) },
];

const BY_ID: ReadonlyMap<string, BoardTemplate> = new Map(BOARD_POOL.map((t) => [t.id, t]));
export const SLOTS = 3;

export interface BoardSlot {
  id: string;
  value: number;
}

export function templateOf(id: string): BoardTemplate | null {
  return BY_ID.get(id) ?? null;
}

/** A seeded pick of `n` templates that are not in `exclude`. */
function draw(gen: number, n: number, exclude: readonly string[]): string[] {
  const rng = new Rng((Math.imul(gen + 1, 0x9e3779b1) ^ 0x2f6b1a53) >>> 0);
  const left = BOARD_POOL.map((t) => t.id).filter((id) => !exclude.includes(id));
  for (let i = left.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [left[i], left[j]] = [left[j], left[i]];
  }
  return left.slice(0, n);
}

/** A new board for a player with none. */
export function newBoardSlots(gen = 0): BoardSlot[] {
  return draw(gen, SLOTS, []).map((id) => ({ id, value: 0 }));
}

/** Repairs a board from a save: unknown ids, repeats and the wrong count are replaced; values are clamped. */
export function sanitizeSlots(raw: unknown, gen: number): BoardSlot[] {
  const out: BoardSlot[] = [];
  if (Array.isArray(raw)) {
    for (const s of raw) {
      if (out.length >= SLOTS) break;
      if (!s || typeof s !== 'object') continue;
      const id = (s as { id?: unknown }).id;
      const v = (s as { value?: unknown }).value;
      const t = typeof id === 'string' ? BY_ID.get(id) : undefined;
      if (!t || out.some((o) => o.id === t.id)) continue;
      out.push({ id: t.id, value: typeof v === 'number' && Number.isFinite(v) ? Math.min(t.goal - 1, Math.max(0, Math.floor(v))) : 0 });
    }
  }
  if (out.length < SLOTS) {
    const fill = draw(gen + out.length, SLOTS - out.length, out.map((o) => o.id));
    out.push(...fill.map((id) => ({ id, value: 0 })));
  }
  return out;
}

export interface Completed {
  id: string;
  label: string;
  coins: number;
  unlock: string | null;
}

export interface BoardStep {
  slots: BoardSlot[];
  gen: number;
  completed: Completed[];
}

/** Counts one finished run on the board. A goal that fills is paid (reported in `completed`) and replaced. */
export function applyRun(slots: readonly BoardSlot[], gen: number, r: RunResult): BoardStep {
  const next: BoardSlot[] = [];
  const completed: Completed[] = [];
  let g = gen;
  for (const s of slots) {
    const t = BY_ID.get(s.id);
    if (!t) continue;
    const add = Math.max(0, Math.floor(t.gain(r)));
    const value = s.value + add;
    if (value >= t.goal) {
      completed.push({ id: t.id, label: t.label, coins: t.coins, unlock: t.unlock ?? null });
      next.push({ id: '', value: 0 }); // refilled below
    } else {
      next.push({ id: s.id, value });
    }
  }
  for (let i = 0; i < next.length; i++) {
    if (next[i].id !== '') continue;
    g++;
    const taken = [...next.map((n) => n.id).filter(Boolean), ...completed.map((c) => c.id)];
    const pick = draw(g, 1, taken)[0] ?? draw(g, 1, next.map((n) => n.id).filter(Boolean))[0];
    next[i] = { id: pick, value: 0 };
  }
  return { slots: next, gen: g, completed };
}
