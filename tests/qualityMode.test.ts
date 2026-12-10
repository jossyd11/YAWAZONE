import { describe, expect, it } from 'vitest';
import { FrameWatch, LOWER_BELOW_FPS, MAX_LOWERINGS, SETTLE_SECONDS, WINDOW_SECONDS, lowerTo, nextPref, parsePref, tierForPref } from '../src/core/perf/qualityMode';
import { QUALITY_TIERS } from '../src/render/qualityConfig';

const strong = { coarsePointer: false, deviceMemory: 8, cores: 8, saveData: false };
const weak = { coarsePointer: true, deviceMemory: 2, cores: 4, saveData: false };

describe('graphics mode (P5)', () => {
  it('nothing saved or anything odd means Auto; a saved tier is a manual choice', () => {
    for (const bad of [null, undefined, '', 'auto', 'ultra', 'HIGH', '1']) expect(parsePref(bad as never)).toBe('auto');
    for (const t of ['high', 'medium', 'low'] as const) expect(parsePref(t)).toBe(t);
  });
  it('the button goes Auto, High, Medium, Low, Auto', () => {
    const seen = ['auto'] as string[];
    let p = parsePref('auto');
    for (let i = 0; i < 4; i++) { p = nextPref(p); seen.push(p); }
    expect(seen).toEqual(['auto', 'high', 'medium', 'low', 'auto']);
  });
  it('Auto uses the device default; a manual tier is used as it is; data saver is always low', () => {
    expect(tierForPref('auto', strong, false)).toBe('medium');
    expect(tierForPref('auto', weak, false)).toBe('low');
    expect(tierForPref('high', weak, false)).toBe('high');
    expect(tierForPref('high', strong, true)).toBe('low');
  });
});

describe('frame watch (P5)', () => {
  const feed = (w: FrameWatch, seconds: number, frame: number): number | null => { let out: number | null = null; for (let t = 0; t < seconds; t += frame) { const r = w.add(frame); if (r !== null) out = r; } return out; };
  it('ignores the settling time, then reports an average per window', () => {
    const w = new FrameWatch();
    expect(feed(w, SETTLE_SECONDS, 0.05)).toBeNull();
    expect(feed(w, WINDOW_SECONDS - 0.5, 0.05)).toBeNull();
    const avg = feed(w, 1, 0.05);
    expect(avg).not.toBeNull();
    expect(avg!).toBeCloseTo(0.05, 3);
  });
  it('reset starts the settling again', () => {
    const w = new FrameWatch();
    feed(w, SETTLE_SECONDS + 3, 0.02);
    w.reset();
    expect(feed(w, SETTLE_SECONDS, 0.02)).toBeNull();
  });
  it('ignores bad frame times', () => {
    const w = new FrameWatch();
    for (const x of [0, -1, NaN, Infinity]) expect(w.add(x)).toBeNull();
  });
});

describe('auto lowering (P5)', () => {
  const slow = 1 / (LOWER_BELOW_FPS - 5);
  const fine = 1 / 60;
  it('steps down one tier on a slow window, never past low', () => {
    expect(lowerTo('auto', 'high', slow, 0)).toBe('medium');
    expect(lowerTo('auto', 'medium', slow, 0)).toBe('low');
    expect(lowerTo('auto', 'low', slow, 0)).toBeNull();
  });
  it('stays when the frame rate is fine', () => {
    expect(lowerTo('auto', 'high', fine, 0)).toBeNull();
    expect(lowerTo('auto', 'high', 1 / LOWER_BELOW_FPS, 0)).toBeNull();
  });
  it('never changes a tier the player picked', () => {
    for (const t of ['high', 'medium', 'low'] as const) expect(lowerTo(t, t, slow, 0)).toBeNull();
  });
  it('stops after a few lowerings', () => {
    expect(lowerTo('auto', 'high', slow, MAX_LOWERINGS)).toBeNull();
  });
});

describe('tier caps (P6)', () => {
  it('every cap falls as the tier falls', () => {
    const { high, medium, low } = QUALITY_TIERS;
    for (const k of ['particles', 'decals', 'bullets', 'drawCalls'] as const) {
      expect(high.caps[k]).toBeGreaterThan(medium.caps[k]);
      expect(medium.caps[k]).toBeGreaterThan(low.caps[k]);
    }
  });
  it('particle and decal caps fit their pools', () => {
    for (const t of Object.values(QUALITY_TIERS)) {
      expect(t.caps.particles).toBeLessThanOrEqual(2600);
      expect(t.caps.decals).toBeLessThanOrEqual(700);
      expect(t.caps.bullets).toBeGreaterThan(0);
    }
  });
});

import { ENEMY_CEILING, enemyRoom, maxAlive, MAX_TIER } from '../src/core/threat';
describe('enemy ceiling (P10)', () => {
  it('never lets a spawn push the count past the ceiling', () => {
    expect(enemyRoom(0, 5)).toBe(5);
    expect(enemyRoom(ENEMY_CEILING - 2, 5)).toBe(2);
    expect(enemyRoom(ENEMY_CEILING, 5)).toBe(0);
    expect(enemyRoom(ENEMY_CEILING + 30, 5)).toBe(0);
  });
  it('is above anything the designed limits allow', () => {
    expect(ENEMY_CEILING).toBeGreaterThan(maxAlive(MAX_TIER) + 4 + 2);
  });
});

import { LOSSES_BEFORE_DROP, tierAfterLoss } from '../src/core/perf/qualityMode';
describe('after a lost graphics context (P7)', () => {
  it('keeps the tier after the first loss, steps down after repeated ones, never below low', () => {
    expect(tierAfterLoss('high', 1)).toBe('high');
    expect(tierAfterLoss('high', LOSSES_BEFORE_DROP)).toBe('medium');
    expect(tierAfterLoss('medium', LOSSES_BEFORE_DROP + 3)).toBe('low');
    expect(tierAfterLoss('low', 9)).toBe('low');
  });
});
