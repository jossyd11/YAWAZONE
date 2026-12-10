import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FOLLOW, followPoint, gaitPose, startState, stepFollow, type FollowState, type FollowTarget } from '../src/core/og/companionFollow';

const T = (x: number, z: number, heading = 0): FollowTarget => ({ x, z, heading });
const sane = (s: FollowState): boolean => [s.x, s.z, s.heading, s.speed, s.phase].every(Number.isFinite);
const arb = fc.record({ x: fc.double({ min: -500, max: 500, noNaN: true }), z: fc.double({ min: -500, max: 500, noNaN: true }), heading: fc.double({ min: -20, max: 20, noNaN: true }) });

describe('followPoint', () => {
  it('is behind and to the left of the heading, at the set distance', () => {
    const p = followPoint(T(0, 0, 0)); // facing +z
    expect(p.z).toBeCloseTo(-FOLLOW.behind, 6);
    expect(p.x).toBeCloseTo(-FOLLOW.left, 6);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(Math.hypot(FOLLOW.behind, FOLLOW.left), 6);
  });
  it('turns with the heading', () => {
    const p = followPoint(T(10, 10, Math.PI)); // facing -z
    expect(p.z).toBeCloseTo(10 + FOLLOW.behind, 6);
  });
});

describe('stepFollow (R9, R11)', () => {
  it('stands still when already at its spot', () => {
    let s = startState(T(5, 5, 1));
    for (let i = 0; i < 100; i++) s = stepFollow(s, T(5, 5, 1), 1 / 60);
    expect(s.speed).toBeCloseTo(0, 6);
    expect(Math.hypot(s.x - followPoint(T(5, 5, 1)).x, s.z - followPoint(T(5, 5, 1)).z)).toBeLessThan(FOLLOW.stopRadius);
  });

  it('catches up with a target that walks away, and then settles', () => {
    let s = startState(T(0, 0, 0));
    let t = T(0, 0, 0);
    for (let i = 0; i < 300; i++) { t = T(0, i * 0.08, 0); s = stepFollow(s, t, 1 / 60); }
    const goal = followPoint(t);
    expect(Math.hypot(s.x - goal.x, s.z - goal.z)).toBeLessThan(1.2);
    for (let i = 0; i < 300; i++) s = stepFollow(s, t, 1 / 60);
    expect(Math.hypot(s.x - goal.x, s.z - goal.z)).toBeLessThan(FOLLOW.stopRadius + 0.05);
    expect(s.speed).toBeLessThan(0.05);
  });

  it('snaps next to CHAGY when left far behind, instead of running across the map', () => {
    const s = stepFollow(startState(T(0, 0)), T(500, 500, 0.3), 1 / 60);
    const goal = followPoint(T(500, 500, 0.3));
    expect([s.x, s.z]).toEqual([goal.x, goal.z]);
    expect(s.speed).toBe(0);
  });

  it('never moves faster than its maximum speed, and never overshoots its spot', () => {
    fc.assert(fc.property(arb, arb, fc.double({ min: 0.001, max: 0.1, noNaN: true }), (a, b, dt) => {
      const s0 = startState(a);
      const t = { x: s0.x + (b.x % 17), z: s0.z + (b.z % 17), heading: b.heading };
      const s1 = stepFollow(s0, t, dt);
      expect(sane(s1)).toBe(true);
      const moved = Math.hypot(s1.x - s0.x, s1.z - s0.z);
      const snapped = Math.hypot(followPoint(t).x - s0.x, followPoint(t).z - s0.z) > FOLLOW.snapDistance;
      if (!snapped) {
        expect(moved).toBeLessThanOrEqual(FOLLOW.maxSpeed * dt + 1e-9);
        const goal = followPoint(t);
        expect(Math.hypot(goal.x - s1.x, goal.z - s1.z)).toBeLessThanOrEqual(Math.hypot(goal.x - s0.x, goal.z - s0.z) + 1e-9);
      }
      return true;
    }));
  });

  it('stays finite and within bounds for any run of frames, including bad input', () => {
    fc.assert(fc.property(fc.array(fc.tuple(arb, fc.oneof(fc.double({ min: -1, max: 1 }), fc.constant(Number.NaN), fc.constant(Infinity))), { minLength: 1, maxLength: 60 }), (steps) => {
      let s = startState(T(0, 0));
      for (const [t, dt] of steps) s = stepFollow(s, t, dt);
      return sane(s) && s.heading <= Math.PI + 1e-9 && s.heading >= -Math.PI - 1e-9 && s.phase >= 0 && s.phase < Math.PI * 2 + 1e-9;
    }));
  });

  it('ignores a bad target or a non-positive dt', () => {
    const s = startState(T(0, 0));
    expect(stepFollow(s, T(Number.NaN, 0), 0.016)).toBe(s);
    expect(stepFollow(s, T(0, 0), 0)).toBe(s);
    expect(stepFollow(s, T(0, 0), -1)).toBe(s);
    expect(stepFollow(s, T(0, 0), Number.NaN)).toBe(s);
  });

  it('moves smoothly: speed never jumps by more than the acceleration limits allow (no jitter)', () => {
    let s = startState(T(0, 0));
    let prev = s.speed;
    for (let i = 0; i < 400; i++) {
      const t = T(Math.sin(i / 40) * 6, i * 0.05, i / 90);
      s = stepFollow(s, t, 1 / 60);
      if (Math.hypot(followPoint(t).x - s.x, followPoint(t).z - s.z) > FOLLOW.snapDistance) { prev = s.speed; continue; }
      // measured speed comes from the distance moved this frame, so allow the limit plus rounding
      expect(Math.abs(s.speed - prev)).toBeLessThanOrEqual(Math.max(FOLLOW.accel, FOLLOW.decel) / 60 + 1e-6);
      prev = s.speed;
    }
  });

  it('faces its walking direction while moving and CHAGY\'s heading when it stops', () => {
    let s = startState(T(0, 0, 0));
    for (let i = 0; i < 90; i++) s = stepFollow(s, T(30 * Math.min(1, i / 60), 0, 0), 1 / 60); // target moves toward +x
    expect(Math.abs(s.heading - Math.PI / 2)).toBeLessThan(0.7);
    const rest = T(30, 0, 2.0);
    for (let i = 0; i < 600; i++) s = stepFollow(s, rest, 1 / 60);
    expect(Math.abs(s.heading - 2.0)).toBeLessThan(0.05);
  });
});

describe('no frantic legs and no snapping turns (found by measuring in the browser)', () => {
  it('at top speed the gait is at most about 2.5 stride cycles a second', () => {
    expect(FOLLOW.maxSpeed / FOLLOW.strideLength).toBeLessThanOrEqual(3);
  });

  it('the gait phase never advances more than 1 radian in a frame at 20 fps, whatever the speed', () => {
    let s = startState(T(0, 0));
    let prev = s.phase;
    for (let i = 0; i < 300; i++) {
      s = stepFollow(s, T(0, i * 0.4, 0), 0.05); // CHAGY sprinting away
      const adv = (s.phase - prev + 2 * Math.PI) % (2 * Math.PI);
      expect(adv).toBeLessThanOrEqual(1);
      prev = s.phase;
    }
  });

  it('turns no faster than the turn-rate limit, even when CHAGY reverses at once', () => {
    fc.assert(fc.property(arb, fc.double({ min: 0.005, max: 0.1, noNaN: true }), (a, dt) => {
      let s: FollowState = { ...startState(a), speed: 0 };
      const turned = [];
      for (let i = 0; i < 20; i++) {
        const t = T(a.x + (i % 2 ? 40 : -40) * 0 + i * (i < 10 ? 0.5 : -0.5), a.z, a.heading + (i < 10 ? 0 : 3));
        const next = stepFollow(s, t, dt);
        if (Math.hypot(followPoint(t).x - s.x, followPoint(t).z - s.z) <= FOLLOW.snapDistance) {
          let d = Math.abs(next.heading - s.heading); d = Math.min(d, 2 * Math.PI - d);
          turned.push(d - FOLLOW.maxTurnRate * dt);
        }
        s = next;
      }
      return turned.every((x) => x <= 1e-9);
    }));
  });
});

describe('gaitPose (R9)', () => {
  it('is still at rest apart from a tiny breathing bob, and never leans', () => {
    const p = gaitPose(0, 1.3, 0.7);
    // (-0 is fine: a swing of nothing)
    expect(Math.abs(p.legSwing)).toBe(0);
    expect(Math.abs(p.armSwing)).toBe(0);
    expect(p.lean).toBe(0);
    expect(Math.abs(p.bob)).toBeLessThanOrEqual(0.012);
  });
  it('swings arms against legs while walking, within fixed limits', () => {
    const p = gaitPose(6, Math.PI / 2, 0);
    expect(p.legSwing).toBeGreaterThan(0);
    expect(p.armSwing).toBeLessThan(0);
    expect(Math.abs(p.legSwing)).toBeLessThanOrEqual(0.7 + 1e-9);
    expect(Math.abs(p.armSwing)).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(p.bob).toBeGreaterThanOrEqual(0);
    expect(p.bob).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(p.lean).toBeLessThanOrEqual(0.08 + 1e-9);
  });
  it('is continuous: a small change of phase or speed makes a small change of pose', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 12, noNaN: true }), fc.double({ min: 0, max: 6.28, noNaN: true }), (speed, phase) => {
      const a = gaitPose(speed, phase, 0), b = gaitPose(speed + 0.01, phase + 0.01, 0);
      return Math.abs(a.legSwing - b.legSwing) < 0.02 && Math.abs(a.armSwing - b.armSwing) < 0.02 && Math.abs(a.bob - b.bob) < 0.01;
    }));
  });
  it('never returns NaN for bad input', () => {
    for (const bad of [Number.NaN, Infinity, -Infinity]) {
      const p = gaitPose(bad, bad, bad);
      expect(Object.values(p).every(Number.isFinite)).toBe(true);
    }
  });
});
