/**
 * Run missions: three small goals chosen for every run, with progress on the HUD and the results screen.
 * Pure. Progress is read from a snapshot of the run's own counters; nothing here changes the game.
 *
 * - The three come from different groups, picked from the run's seed (a Daily or a challenge gives the same three).
 * - Each completed mission adds `MISSION_BONUS` to the score once. The leaderboard's own score cap still applies.
 * - These are separate from the rolling "contracts" the game already has (`core/missions.ts`).
 */
import { Rng } from '../rng';

export interface RunSnapshot {
  kills: number;
  tier: number;
  phases: number;
  dashes: number;
  freed: number;
  contracts: number;
  powerups: number;
  maruDown: boolean;
  /** Seconds played this run (game time). */
  seconds: number;
}

export type MissionGroup = 'combat' | 'skill' | 'progress';

export interface MissionTemplate {
  readonly id: string;
  readonly group: MissionGroup;
  readonly goal: number;
  readonly label: string;
  /** A shorter wording for small touch screens. */
  readonly short: string;
  readonly read: (s: RunSnapshot) => number;
}

export const MISSION_BONUS = 750;

export const MISSION_POOL: readonly MissionTemplate[] = [
  { id: 'kills30', group: 'combat', goal: 30, label: 'DEFEAT 30 HOSTILES', short: '30 HOSTILES', read: (s) => s.kills },
  { id: 'kills60', group: 'combat', goal: 60, label: 'DEFEAT 60 HOSTILES', short: '60 HOSTILES', read: (s) => s.kills },
  { id: 'maru', group: 'combat', goal: 1, label: 'SILENCE MARU', short: 'SILENCE MARU', read: (s) => (s.maruDown ? 1 : 0) },
  { id: 'phases5', group: 'skill', goal: 5, label: 'PHASE-DODGE 5 HITS', short: '5 PHASES', read: (s) => s.phases },
  { id: 'dashes12', group: 'skill', goal: 12, label: 'DASH 12 TIMES', short: '12 DASHES', read: (s) => s.dashes },
  { id: 'powerups4', group: 'skill', goal: 4, label: 'USE 4 POWER-UPS', short: '4 POWER-UPS', read: (s) => s.powerups },
  { id: 'tier3', group: 'progress', goal: 3, label: 'REACH TIER 3', short: 'TIER 3', read: (s) => s.tier },
  { id: 'freed2', group: 'progress', goal: 2, label: 'FREE 2 SQUIRRELS', short: 'FREE 2', read: (s) => s.freed },
  { id: 'contracts3', group: 'progress', goal: 3, label: 'CLEAR 3 CONTRACTS', short: '3 CONTRACTS', read: (s) => s.contracts },
];

const BY_ID: ReadonlyMap<string, MissionTemplate> = new Map(MISSION_POOL.map((m) => [m.id, m]));
const GROUPS: readonly MissionGroup[] = ['combat', 'skill', 'progress'];

/** One mission from each group, chosen from the seed. */
export function pickMissions(seed: number): string[] {
  const rng = new Rng((seed ^ 0x51ed270b) >>> 0);
  return GROUPS.map((g) => rng.pick(MISSION_POOL.filter((m) => m.group === g)).id);
}

export interface MissionProgress {
  id: string;
  label: string;
  short: string;
  value: number;
  goal: number;
  done: boolean;
}

export interface MissionBoard {
  ids: readonly string[];
  /** Ids already completed (and paid). */
  done: readonly string[];
}

export function newBoard(seed: number): MissionBoard {
  return { ids: pickMissions(seed), done: [] };
}

export function progressOf(board: MissionBoard, snap: RunSnapshot): MissionProgress[] {
  const out: MissionProgress[] = [];
  for (const id of board.ids) {
    const t = BY_ID.get(id);
    if (!t) continue;
    const value = Math.max(0, Math.min(t.goal, Math.floor(t.read(snap))));
    out.push({ id, label: t.label, short: t.short, value, goal: t.goal, done: board.done.includes(id) || value >= t.goal });
  }
  return out;
}

/** Marks the missions the snapshot completes. `fresh` is the ones completed just now (pay each once). */
export function update(board: MissionBoard, snap: RunSnapshot): { board: MissionBoard; fresh: MissionProgress[] } {
  const prog = progressOf(board, snap);
  const fresh = prog.filter((p) => p.done && !board.done.includes(p.id));
  if (fresh.length === 0) return { board, fresh };
  return { board: { ids: board.ids, done: [...board.done, ...fresh.map((f) => f.id)] }, fresh };
}
