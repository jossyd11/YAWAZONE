import { describe, expect, it } from 'vitest';
import { CALM_HITSTOP, motionPolicy } from '../src/core/feel/motion';

describe('motion policy (D1)', () => {
  it('defaults to full motion', () => {
    expect(motionPolicy({ shake: null, osReduced: false })).toEqual({ shake: true, cameraKick: true, hudJitter: true, calmUi: false, hitstopScale: 1 });
  });
  it('shake off removes shake, camera kick and HUD jitter but keeps the hit-stop and the UI animation', () => {
    expect(motionPolicy({ shake: false, osReduced: false })).toEqual({ shake: false, cameraKick: false, hudJitter: false, calmUi: false, hitstopScale: 1 });
  });
  it('system reduced motion follows through when the shake setting is left on automatic', () => {
    expect(motionPolicy({ shake: null, osReduced: true })).toEqual({ shake: false, cameraKick: false, hudJitter: false, calmUi: true, hitstopScale: CALM_HITSTOP });
  });
  it('an explicit shake choice is honoured for shake, but the system request still stops camera kicks and jitter', () => {
    const p = motionPolicy({ shake: true, osReduced: true });
    expect(p.shake).toBe(true);
    expect(p.cameraKick).toBe(false);
    expect(p.hudJitter).toBe(false);
    expect(p.calmUi).toBe(true);
  });
  it('the hit-stop is shorter under reduced motion but never zero', () => {
    expect(CALM_HITSTOP).toBeGreaterThan(0);
    expect(CALM_HITSTOP).toBeLessThan(1);
  });
});
