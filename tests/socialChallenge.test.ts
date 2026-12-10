import { describe, expect, it } from 'vitest';
import { SocialFeature, type RunEndStats } from '../src/game/social/SocialFeature';
import { DAILY_RUN } from '../src/core/social';
import type { SaveStorage } from '../src/core/regions/saveGame';

const NOW = Date.UTC(2026, 11, 10, 12, 0, 0);
const stats: RunEndStats = { runScore: 5000, alliesFreed: 2, enemiesDefeated: 30, contractsCompleted: 2, region: 'campus', simNow: 100 };
function memory() {
  const data: Record<string, string> = {};
  const writes: string[] = [];
  const storage: SaveStorage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; writes.push(k); } };
  return { data, writes, storage };
}
const feature = (m = memory()) => ({ m, s: new SocialFeature(() => NOW, m.storage, true) });

describe('challenge runs (R2, R7)', () => {
  it('gives the same challenge for the same code, on any device', () => {
    const a = feature().s.challengeForCode('K7P2M9QX');
    const b = feature().s.challengeForCode('K7P2M9QX');
    expect(a).toEqual(b);
    expect(a.code).toBe('K7P2M9QX');
  });

  it('runs on the daily machinery: same timer and the challenge\'s own modifier and seeds', () => {
    const { s } = feature();
    const c = s.challengeForCode('K7P2M9QX');
    const setup = s.beginRun(c, 0);
    expect(s.daily?.code).toBe('K7P2M9QX');
    expect(setup.rngSeed).toBe(c.seed);
    expect(setup.stormSeed).toBe(c.stormSeed);
    expect(setup.cageSeed).toBe(c.cageAnchorSeed);
    expect(setup.contractOrder).toEqual(c.contractIds);
    expect(s.timeLeft(0)).toBe(DAILY_RUN.limitSec);
    expect(s.timedOut(DAILY_RUN.limitSec + 1)).toBe(true);
  });

  it('is never recorded as a Daily: no best, no days played, nothing written', () => {
    const { m, s } = feature();
    const before = JSON.stringify(s.progress);
    s.beginRun(s.challengeForCode('K7P2M9QX'), 0);
    const result = s.endRun('victory', stats);
    expect(result).toBeNull();
    expect(s.lastResult).toBeNull();
    expect(JSON.stringify(s.progress)).toBe(before);
    expect(m.writes).toEqual([]);
    expect(s.endText('victory')).toBeNull(); // the game's own results text, not a Daily one
  });

  it('records a real Daily as before, and the two do not mix', () => {
    const { m, s } = feature();
    s.beginRun(s.todayChallenge(), 0);
    const r = s.endRun('victory', stats);
    expect(r).not.toBeNull();
    expect(m.writes.length).toBeGreaterThan(0);
    const afterDaily = JSON.stringify(s.progress);
    const writesAfterDaily = m.writes.length;
    s.beginRun(s.challengeForCode('K7P2M9QX'), 0);
    s.endRun('robots', { ...stats, runScore: 999_999 });
    expect(JSON.stringify(s.progress)).toBe(afterDaily);
    expect(m.writes.length).toBe(writesAfterDaily);
  });

  it('AGAIN plays the same friend\'s challenge, then a normal run, a Daily replays the Daily', () => {
    const { s } = feature();
    const c = s.challengeForCode('K7P2M9QX');
    s.beginRun(c, 0);
    s.endRun('robots', stats);
    expect(s.againChallenge()).toBe(c);
    s.beginRun(s.againChallenge(), 0);
    s.endRun('robots', stats);
    expect(s.againChallenge()?.code).toBe('K7P2M9QX');
    // a normal run in between forgets it
    s.beginRun(null, 0);
    s.endRun('robots', stats);
    expect(s.againChallenge()).toBeNull();
    s.beginRun(s.todayChallenge(), 0);
    s.endRun('robots', stats);
    expect(s.againChallenge()?.date).toBe('2026-12-10');
    expect(s.againChallenge()?.code).toBeUndefined();
  });

  it('does nothing when the social feature is off', () => {
    const m = memory();
    const off = new SocialFeature(() => NOW, m.storage, false);
    const setup = off.beginRun(off.challengeForCode('K7P2M9QX'), 0);
    expect(setup.daily).toBeNull();
    expect(off.againChallenge()).toBeNull();
    expect(m.writes).toEqual([]);
  });
});
