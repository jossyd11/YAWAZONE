/**
 * Where the OG companion stands and how it moves. Pure: no three, no DOM, so it is tested without a browser.
 * The companion is visual only. It has no collision and nothing in the game reads its position.
 */
import { clamp, damp, wrapAngle } from '../math';

export const FOLLOW = {
  /** Metres behind CHAGY's heading, and to his left. */
  behind: 1.7,
  left: 0.9,
  /** Faster than CHAGY's sprint, so it keeps up. */
  maxSpeed: 9,
  accel: 26,
  decel: 34,
  /** Speed wanted per metre of gap, so it eases in. */
  gain: 4,
  /** Inside this gap it stands still. */
  stopRadius: 0.3,
  /** Further than this behind and it appears next to CHAGY instead of running across the map. */
  snapDistance: 18,
  /** Metres per full stride cycle (left step and right step). A runner at 6 m/s makes about 2 cycles a second. */
  strideLength: 3,
  /** Radians per second it can turn. Stops a snap of the heading when CHAGY changes direction. */
  maxTurnRate: 7,
  /** Largest dt used (a frame after a stall must not fling it). */
  maxDt: 0.1,
} as const;

export interface FollowState {
  x: number;
  z: number;
  /** Radians, forward is (sin h, cos h) as for the player. */
  heading: number;
  /** Metres per second it is really moving at. */
  speed: number;
  /** Gait phase in radians, advances with distance walked. */
  phase: number;
}

export interface FollowTarget {
  x: number;
  z: number;
  heading: number;
}

const finite = (n: number): boolean => Number.isFinite(n);

/** The spot the companion tries to stand on: behind and to the left of the target's heading. */
export function followPoint(t: FollowTarget): { x: number; z: number } {
  const fx = Math.sin(t.heading), fz = Math.cos(t.heading);
  const rx = Math.cos(t.heading), rz = -Math.sin(t.heading);
  return { x: t.x - fx * FOLLOW.behind - rx * FOLLOW.left, z: t.z - fz * FOLLOW.behind - rz * FOLLOW.left };
}

/** A companion standing at its spot, at rest. */
export function startState(t: FollowTarget): FollowState {
  const p = followPoint(t);
  return { x: p.x, z: p.z, heading: wrapAngle(t.heading), speed: 0, phase: 0 };
}

/** One step. Bad input leaves the state as it was. Never overshoots its spot and never exceeds `maxSpeed`. */
export function stepFollow(s: FollowState, t: FollowTarget, dtIn: number): FollowState {
  if (!finite(dtIn) || dtIn <= 0 || !finite(t.x) || !finite(t.z) || !finite(t.heading)) return s;
  const dt = Math.min(dtIn, FOLLOW.maxDt);
  const goal = followPoint(t);
  const dx = goal.x - s.x, dz = goal.z - s.z;
  const dist = Math.hypot(dx, dz);

  if (dist > FOLLOW.snapDistance) return startState(t);

  const wanted = dist > FOLLOW.stopRadius ? Math.min(FOLLOW.maxSpeed, dist * FOLLOW.gain) : 0;
  const change = clamp(wanted - s.speed, -FOLLOW.decel * dt, FOLLOW.accel * dt);
  const speed = clamp(s.speed + change, 0, FOLLOW.maxSpeed);
  const step = Math.min(speed * dt, dist);
  const x = dist > 0 ? s.x + (dx / dist) * step : s.x;
  const z = dist > 0 ? s.z + (dz / dist) * step : s.z;

  // face the way it walks; when it stops, turn to CHAGY's heading
  const walkHeading = dist > 0 ? Math.atan2(dx, dz) : s.heading;
  const face = speed > 0.4 ? walkHeading : t.heading;
  const wantTurn = wrapAngle(face - s.heading) * damp(speed > 0.4 ? 12 : 6, dt);
  const limit = FOLLOW.maxTurnRate * dt;
  const heading = wrapAngle(s.heading + clamp(wantTurn, -limit, limit));

  const moved = Math.hypot(x - s.x, z - s.z);
  const phase = (s.phase + (moved / FOLLOW.strideLength) * Math.PI * 2) % (Math.PI * 2);
  return { x, z, heading, speed: dt > 0 ? moved / dt : 0, phase };
}

export interface Pose {
  /** Radians about the hip, positive swings the foot forward. */
  legSwing: number;
  /** Radians about the shoulder, opposite to the legs. */
  armSwing: number;
  /** Metres the whole body rises. */
  bob: number;
  /** Radians the whole body leans forward (rigid, so the waist cannot pinch). */
  lean: number;
}

/** Limb and body motion for a gait phase at a speed. `idleT` (seconds) drives a slow breathing bob at rest. */
export function gaitPose(speed: number, phase: number, idleT: number): Pose {
  const s = finite(speed) ? clamp(speed / 4, 0, 1) : 0;
  const ph = finite(phase) ? phase : 0;
  const breathe = finite(idleT) ? Math.sin(idleT * 2) * 0.012 * (1 - s) : 0;
  return {
    legSwing: Math.sin(ph) * 0.7 * s,
    armSwing: -Math.sin(ph) * 0.6 * s,
    bob: Math.abs(Math.sin(ph)) * 0.05 * s + breathe,
    lean: 0.08 * s,
  };
}
