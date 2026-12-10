/**
 * The player's meta progress: coins, the mission board, owned and equipped items. Pure. Part of the profile (v2).
 */
import { applyRun, newBoardSlots, sanitizeSlots, type BoardSlot, type Completed, type RunResult } from './board';
import { equip, grant, itemById, type Purse } from './shop';

export const MAX_COINS = 9_999_999;
/** The most coins one run can pay. */
export const MAX_RUN_COINS = 200;

export interface Progress extends Purse {
  gen: number;
  board: BoardSlot[];
  runs: number;
  wins: number;
}

export function defaultProgress(): Progress {
  return { coins: 0, earned: 0, owned: [], trail: null, crosshair: null, loadout: null, gen: 0, board: newBoardSlots(0), runs: 0, wins: 0 };
}

function count(v: unknown, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;
}

/** A progress from a save. Never throws; unknown or impossible values are repaired. */
export function sanitizeProgress(raw: unknown): Progress {
  const d = defaultProgress();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const o = raw as Record<string, unknown>;
  const owned = Array.isArray(o.owned) ? [...new Set(o.owned.filter((x): x is string => typeof x === 'string' && !!itemById(x)))] : [];
  const gen = count(o.gen, 1_000_000);
  let w: Purse = { coins: count(o.coins, MAX_COINS), earned: count(o.earned, 1_000_000_000), owned, trail: null, crosshair: null, loadout: null };
  // an equipped item must be owned and of the right kind
  w = equip(w, 'trail', typeof o.trail === 'string' ? o.trail : null);
  w = equip(w, 'crosshair', typeof o.crosshair === 'string' ? o.crosshair : null);
  w = equip(w, 'loadout', typeof o.loadout === 'string' ? o.loadout : null);
  return { ...w, gen, board: sanitizeSlots(o.board, gen), runs: count(o.runs, 1_000_000), wins: count(o.wins, 1_000_000) };
}

/** Coins for a finished run. A run shorter than 20 seconds pays nothing, so restarting over and over earns nothing. */
export function coinsForRun(r: RunResult): number {
  if (r.seconds < 20) return 0;
  const c = Math.min(40, Math.floor(r.score / 1000)) + r.tier * 5 + (r.won ? 60 : 0) + r.missionsDone * 20 + 5;
  return Math.min(MAX_RUN_COINS, Math.max(0, c));
}

export interface Settlement {
  progress: Progress;
  /** Coins for the run itself. */
  runCoins: number;
  /** Board goals this run finished (each paid its own coins and maybe an item). */
  completed: Completed[];
}

/** Counts a finished run: pays coins, moves the board, and grants any item a finished goal unlocks. */
export function settleRun(p: Progress, r: RunResult): Settlement {
  const runCoins = coinsForRun(r);
  const step = applyRun(p.board, p.gen, r);
  let w: Purse = p;
  for (const c of step.completed) if (c.unlock) w = grant(w, c.unlock);
  const bonus = step.completed.reduce((a, c) => a + c.coins, 0);
  const gained = runCoins + bonus;
  const progress: Progress = {
    ...p,
    ...w,
    coins: Math.min(MAX_COINS, p.coins + gained),
    earned: Math.min(1_000_000_000, p.earned + gained),
    gen: step.gen,
    board: step.slots,
    runs: Math.min(1_000_000, p.runs + (r.seconds >= 20 ? 1 : 0)),
    wins: Math.min(1_000_000, p.wins + (r.won ? 1 : 0)),
  };
  return { progress, runCoins, completed: step.completed };
}

/** The coins and items part of a progress, for the shop functions. */
export function purseOf(p: Progress): Purse {
  return { coins: p.coins, earned: p.earned, owned: p.owned, trail: p.trail, crosshair: p.crosshair, loadout: p.loadout };
}

export function withPurse(p: Progress, w: Purse): Progress {
  return { ...p, ...w };
}
