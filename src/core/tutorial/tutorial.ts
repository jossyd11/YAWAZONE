/**
 * The first-run tutorial as a pure state machine. It watches what the player does (a read-only `Probe`
 * taken every frame) and moves to the next step when the player has done the thing. It never changes the game.
 *
 * Steps: move, weapon, fire, dash, debt, then done. `skip()` ends it at any point.
 */
export type StepId = 'move' | 'weapon' | 'fire' | 'dash' | 'debt';
export const STEPS: readonly StepId[] = ['move', 'weapon', 'fire', 'dash', 'debt'];

export interface Probe {
  /** True while a run is being played (not paused, not dead). */
  active: boolean;
  /** Distance travelled on foot is measured from positions. */
  x: number;
  z: number;
  /** A weapon is in CHAGY's hand. */
  armed: boolean;
  /** Shots fired this run. */
  shots: number;
  /** Dashes made this run. */
  dashes: number;
}

/** Metres to walk for the move step. */
export const MOVE_GOAL = 6;
/** Seconds the debt step stays up before it finishes by itself. */
export const DEBT_SECONDS = 8;

export interface TutorialState {
  /** The current step, or null when finished or skipped. */
  step: StepId | null;
  finished: boolean;
  skipped: boolean;
  walked: number;
  lastX: number | null;
  lastZ: number | null;
  baseShots: number | null;
  baseDashes: number | null;
  debtSeen: number;
}

export function startTutorial(): TutorialState {
  return { step: 'move', finished: false, skipped: false, walked: 0, lastX: null, lastZ: null, baseShots: null, baseDashes: null, debtSeen: 0 };
}

function next(s: TutorialState, from: StepId): TutorialState {
  const i = STEPS.indexOf(from);
  const n = STEPS[i + 1] ?? null;
  // the counters are read again on the next frame, so only what the player does during a step counts for it
  return { ...s, step: n, finished: n === null, baseShots: null, baseDashes: null };
}

/** Advances by one frame. Returns the same object when nothing changed. */
export function observe(s: TutorialState, p: Probe, dt: number): TutorialState {
  if (s.step === null || !p.active) return s;
  let cur = s;
  if (cur.lastX === null || cur.lastZ === null) cur = { ...cur, lastX: p.x, lastZ: p.z };
  if (cur.baseShots === null) cur = { ...cur, baseShots: p.shots };
  if (cur.baseDashes === null) cur = { ...cur, baseDashes: p.dashes };
  switch (cur.step) {
    case 'move': {
      const step = Math.hypot(p.x - (cur.lastX ?? p.x), p.z - (cur.lastZ ?? p.z));
      // a jump of more than 3 m in one frame is a teleport or a respawn, not walking
      const walked = cur.walked + (step < 3 ? step : 0);
      cur = { ...cur, walked, lastX: p.x, lastZ: p.z };
      return walked >= MOVE_GOAL ? next(cur, 'move') : cur;
    }
    case 'weapon':
      return p.armed ? next(cur, 'weapon') : cur;
    case 'fire':
      // a weapon taken away goes back one step so the prompt stays true
      if (!p.armed) return { ...cur, step: 'weapon' };
      return p.shots > (cur.baseShots ?? p.shots) ? next(cur, 'fire') : cur;
    case 'dash':
      return p.dashes > (cur.baseDashes ?? p.dashes) ? next(cur, 'dash') : cur;
    case 'debt': {
      const debtSeen = cur.debtSeen + Math.max(0, dt);
      cur = { ...cur, debtSeen };
      return debtSeen >= DEBT_SECONDS ? next(cur, 'debt') : cur;
    }
    default:
      return cur;
  }
}

/** Ends the tutorial now. */
export function skip(s: TutorialState): TutorialState {
  return { ...s, step: null, skipped: true, finished: false };
}

export function stepNumber(s: TutorialState): number {
  return s.step === null ? STEPS.length : STEPS.indexOf(s.step) + 1;
}
