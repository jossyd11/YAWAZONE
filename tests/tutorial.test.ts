import { describe, expect, it } from 'vitest';
import { DEBT_SECONDS, MOVE_GOAL, observe, skip, startTutorial, type Probe, type TutorialState } from '../src/core/tutorial/tutorial';

/** One quiet frame, then the frame with the action: the counters are read again when a step begins. */
const quiet = (s: TutorialState, p: Probe): TutorialState => observe(s, p, 0.1);
const P = (o: Partial<Probe> = {}): Probe => ({ active: true, x: 0, z: 0, armed: false, shots: 0, dashes: 0, ...o });

describe('tutorial', () => {
  it('starts on move and ignores frames while not active', () => {
    let s = startTutorial();
    s = observe(s, P({ active: false, x: 100 }), 1);
    expect(s.step).toBe('move');
  });
  it('move needs real walking, not a teleport', () => {
    let s = observe(startTutorial(), P(), 0.1);
    s = observe(s, P({ x: 50 }), 0.1);
    expect(s.step).toBe('move');
    for (let i = 1; i <= MOVE_GOAL; i++) s = observe(s, P({ x: 50 + i }), 0.1);
    expect(s.step).toBe('weapon');
  });
  it('goes through weapon, fire, dash, debt to finished', () => {
    let s = startTutorial();
    s = observe(s, P(), 0.1);
    for (let i = 1; i <= MOVE_GOAL; i++) s = observe(s, P({ x: i }), 0.1);
    expect(s.step).toBe('weapon');
    s = observe(s, P({ x: MOVE_GOAL, armed: true }), 0.1);
    expect(s.step).toBe('fire');
    s = quiet(s, P({ x: MOVE_GOAL, armed: true }));
    s = observe(s, P({ x: MOVE_GOAL, armed: true, shots: 1 }), 0.1);
    expect(s.step).toBe('dash');
    s = quiet(s, P({ x: MOVE_GOAL, armed: true, shots: 1 }));
    s = observe(s, P({ x: MOVE_GOAL, armed: true, shots: 1, dashes: 1 }), 0.1);
    expect(s.step).toBe('debt');
    s = observe(s, P({ x: MOVE_GOAL }), DEBT_SECONDS);
    expect(s.step).toBeNull();
    expect(s.finished).toBe(true);
  });
  it('shots fired before the fire step do not count', () => {
    let s = startTutorial();
    s = observe(s, P({ shots: 4 }), 0.1);
    for (let i = 1; i <= MOVE_GOAL; i++) s = observe(s, P({ x: i, shots: 4 }), 0.1);
    s = observe(s, P({ x: MOVE_GOAL, armed: true, shots: 4 }), 0.1);
    expect(s.step).toBe('fire');
  });
  it('a dash made before the dash step does not finish it', () => {
    let s = startTutorial();
    s = observe(s, P(), 0.1);
    for (let i = 1; i <= MOVE_GOAL; i++) s = observe(s, P({ x: i, dashes: 1 }), 0.1);
    const at = { x: MOVE_GOAL, armed: true, dashes: 1 };
    s = observe(s, P(at), 0.1); // weapon done, now fire
    s = quiet(s, P(at));
    s = observe(s, P({ ...at, shots: 1 }), 0.1); // fired, now dash
    expect(s.step).toBe('dash');
    s = quiet(s, P({ ...at, shots: 1 }));
    expect(s.step).toBe('dash'); // the earlier dash is not counted
    s = observe(s, P({ ...at, shots: 1, dashes: 2 }), 0.1);
    expect(s.step).toBe('debt');
  });
  it('losing the weapon during fire goes back to weapon', () => {
    let s: TutorialState = { ...startTutorial(), step: 'fire', baseShots: 0 };
    s = observe(s, P({ armed: false }), 0.1);
    expect(s.step).toBe('weapon');
  });
  it('skip ends it and is not "finished"', () => {
    const s = skip(startTutorial());
    expect(s.step).toBeNull();
    expect(s.skipped).toBe(true);
    expect(s.finished).toBe(false);
    expect(observe(s, P({ x: 99 }), 1)).toBe(s);
  });
});
