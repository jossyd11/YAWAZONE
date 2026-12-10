import { describe, expect, it } from 'vitest';
import { ASSUMED_BYTES, LoadProgress } from '../src/core/perf/loadProgress';

describe('load progress (P2)', () => {
  it('starts at 0 and reaches 1 when every file is done', () => {
    const p = new LoadProgress();
    expect(p.fraction()).toBe(0);
    p.begin('a'); p.begin('b');
    p.update('a', 500, 1000); p.update('b', 0, 3000);
    expect(p.fraction()).toBeCloseTo(500 / 4000, 5);
    p.done('a'); p.done('b');
    expect(p.fraction()).toBe(1);
  });
  it('counts a file of unknown size as an assumed size, so one small file does not read as complete', () => {
    const p = new LoadProgress();
    p.begin('big'); p.begin('small');
    p.update('small', 10, 10); p.done('small');
    expect(p.fraction()).toBeLessThan(0.6);
    expect(ASSUMED_BYTES).toBeGreaterThan(0);
  });
  it('never goes backwards when a bigger file turns up', () => {
    const p = new LoadProgress();
    p.begin('a'); p.update('a', 900, 1000);
    const before = p.fraction();
    p.begin('b'); p.update('b', 0, 9000);
    expect(p.fraction()).toBeGreaterThanOrEqual(before);
    let last = p.fraction();
    for (let i = 1; i <= 9; i++) { p.update('b', i * 1000, 9000); const f = p.fraction(); expect(f).toBeGreaterThanOrEqual(last); last = f; }
  });
  it('a size larger than reported is tolerated, and bad numbers are ignored', () => {
    const p = new LoadProgress();
    p.update('a', 2000, 1000);
    p.update('a', NaN, -5);
    expect(p.fraction()).toBeLessThanOrEqual(1);
    expect(p.fraction()).toBeGreaterThan(0);
  });
  it('tells listeners as it moves', () => {
    const p = new LoadProgress();
    const seen: number[] = [];
    const off = p.onChange((f) => seen.push(f));
    p.update('a', 100, 1000); p.update('a', 500, 1000); off(); p.update('a', 900, 1000);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBeGreaterThan(seen[0]);
  });
});

import { barPercent } from '../src/core/perf/loadBar';
describe('loading bar percent (P2)', () => {
  it('downloads fill 85%, then 90% while building, then 100%', () => {
    expect(barPercent('downloading', 0)).toBe(0);
    expect(barPercent('downloading', 0.5)).toBe(43);
    expect(barPercent('downloading', 1)).toBe(85);
    expect(barPercent('building', 0.2)).toBe(90);
    expect(barPercent('done', 0)).toBe(100);
  });
  it('is safe for bad input and never above 85 while downloading', () => {
    expect(barPercent('downloading', NaN)).toBe(0);
    expect(barPercent('downloading', 7)).toBe(85);
    expect(barPercent('downloading', -3)).toBe(0);
  });
});
