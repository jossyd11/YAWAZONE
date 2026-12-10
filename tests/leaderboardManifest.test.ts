import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { buildRun, CAREER_BOARD, clampInt, levelInfo, levelLabel, RUN_BOARD, RUN_MODES, SCORE_MAX, SCORE_MIN, STAT_RANGES, XP_PER_LEVEL } from '../src/core/leaderboard/boards';

interface Column { key: string; label: string; format?: string; order?: string; min?: number; max?: number; agg?: string; of?: string }
interface Variant { key: string; label: string; values: Array<{ key: string; label: string }> }
interface Board { key: string; label: string; order: string; min?: number; max?: number; keep: string; from?: string; scoreAgg?: string; scoreLabel?: string; runsPerPlayer?: number; columns: Column[]; variants: Variant[] }

const manifest = JSON.parse(readFileSync('opengame.json', 'utf8')) as { leaderboards: Board[] };
const boards = manifest.leaderboards;
const run = boards.find((b) => b.key === RUN_BOARD)!;
const career = boards.find((b) => b.key === CAREER_BOARD)!;

describe('opengame.json boards (R1, R2)', () => {
  it('declares the run board and the career board', () => {
    expect(run).toBeDefined();
    expect(career).toBeDefined();
  });

  it('stays inside the platform limits', () => {
    expect(boards.length).toBeLessThanOrEqual(25);
    for (const b of boards) {
      expect(b.key).toMatch(/^[a-z][a-z0-9_]{0,47}$/);
      expect(b.label.length).toBeLessThanOrEqual(60);
      expect((b.scoreLabel ?? '').length).toBeLessThanOrEqual(24);
      expect(b.columns.length).toBeLessThanOrEqual(8);
      expect(b.variants.length).toBeLessThanOrEqual(3);
      let combos = 1;
      for (const v of b.variants) {
        expect(v.label.length).toBeLessThanOrEqual(24);
        expect(v.values.length).toBeGreaterThanOrEqual(1);
        expect(v.values.length).toBeLessThanOrEqual(12);
        for (const val of v.values) {
          expect(val.key).not.toBe('all');
          expect(val.label.length).toBeLessThanOrEqual(24);
        }
        combos *= v.values.length + 1;
      }
      expect(combos).toBeLessThanOrEqual(48);
      for (const c of b.columns) {
        expect(c.key).toMatch(/^[a-z][a-z0-9_]{0,31}$/);
        expect(['score', 'rank', 'player', 'name', 'all']).not.toContain(c.key);
        expect(c.label.length).toBeGreaterThanOrEqual(1);
        expect(c.label.length).toBeLessThanOrEqual(24);
      }
      expect(new Set(b.columns.map((c) => c.key)).size).toBe(b.columns.length);
    }
  });

  it('run board keeps every run, 20 a player, score 0 to 1,000,000', () => {
    expect(run.keep).toBe('runs');
    expect(run.runsPerPlayer).toBe(20);
    expect(run.min).toBe(SCORE_MIN);
    expect(run.max).toBe(SCORE_MAX);
    expect(run.order).toBe('desc');
  });

  it('every run column has the key and range the code clamps to, and nothing else', () => {
    expect(run.columns.map((c) => c.key).sort()).toEqual(Object.keys(STAT_RANGES).sort());
    for (const c of run.columns) {
      const [lo, hi] = STAT_RANGES[c.key as keyof typeof STAT_RANGES];
      expect([c.key, c.min, c.max]).toEqual([c.key, lo, hi]);
    }
  });

  it('time ranks the shortest run first and is capped at 2 hours', () => {
    const time = run.columns.find((c) => c.key === 'time')!;
    expect(time.order).toBe('asc');
    expect(time.format).toBe('duration_s');
    expect(time.max).toBe(7200);
  });

  it('mode variant offers exactly the modes the code can send', () => {
    const mode = run.variants.find((v) => v.key === 'mode')!;
    expect(mode.values.map((v) => v.key)).toEqual([...RUN_MODES]);
  });

  it('career board is fed by the run board, sums the score as XP, has no range, and shares its variants', () => {
    expect(career.keep).toBe('career');
    expect(career.from).toBe(RUN_BOARD);
    expect(career.scoreAgg).toBe('sum');
    expect(career.scoreLabel).toBe('XP');
    expect(career.min).toBeUndefined();
    expect(career.max).toBeUndefined();
    expect(career.variants).toEqual(run.variants);
  });

  it('career columns read real run columns', () => {
    const runKeys = new Set([...run.columns.map((c) => c.key), 'score']);
    for (const c of career.columns) {
      if (c.agg && c.agg !== 'count') expect(runKeys.has(c.of ?? '')).toBe(true);
    }
  });
});

describe('buildRun (R3, R4)', () => {
  const base = { score: 12345, kills: 40, tier: 2, flow: 7, freed: 1, durationMs: 215_400, mode: 'standard' as const };

  it('maps a normal run', () => {
    expect(buildRun(base)).toEqual({
      value: 12345,
      stats: { kills: 40, tier: 2, flow: 7, freed: 1, time: 215 },
      tags: { mode: 'standard' },
      meta: { mode: 'standard', duration_ms: 215_000 },
    });
  });

  it('has nothing to rank for a zero, negative or non-numeric score', () => {
    for (const score of [0, 0.5, 5e-324, -5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) expect(buildRun({ ...base, score })).toBeNull();
    expect(buildRun({ ...base, score: '9' as unknown as number })).toBeNull();
  });

  it('clamps an over-range score and stats instead of letting the platform clamp them', () => {
    const r = buildRun({ ...base, score: 5_000_000, kills: 99_999, tier: 9, flow: 1e9, freed: 500, durationMs: 99 * 3_600_000 })!;
    expect(r.value).toBe(SCORE_MAX);
    expect(r.stats).toEqual({ kills: 5000, tier: 4, flow: 1000, freed: 99, time: 7200 });
    expect(r.meta.duration_ms).toBe(7_200_000);
  });

  it('treats a bad stat as the column minimum, and a bad mode as standard', () => {
    const r = buildRun({ ...base, kills: Number.NaN, tier: -3, durationMs: Number.NaN, mode: 'hack' as never })!;
    expect(r.stats.kills).toBe(0);
    expect(r.stats.tier).toBe(0);
    expect(r.stats.time).toBe(0);
    expect(r.tags.mode).toBe('standard');
  });

  it('keeps every number a finite whole number inside its range, for any input', () => {
    fc.assert(fc.property(fc.double({ noNaN: false }), fc.double({ noNaN: false }), fc.double({ noNaN: false }), fc.constantFrom(...RUN_MODES), (score, kills, ms, mode) => {
      const r = buildRun({ score, kills, tier: kills, flow: kills, freed: kills, durationMs: ms, mode });
      if (r === null) return true;
      expect(Number.isInteger(r.value)).toBe(true);
      expect(r.value).toBeGreaterThanOrEqual(1);
      expect(r.value).toBeLessThanOrEqual(SCORE_MAX);
      for (const [k, [lo, hi]] of Object.entries(STAT_RANGES)) {
        const v = r.stats[k as keyof typeof STAT_RANGES];
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(lo);
        expect(v).toBeLessThanOrEqual(hi);
      }
      expect(r.meta.duration_ms).toBeLessThanOrEqual(7_200_000);
      return true;
    }));
  });

  it('meta stays inside what the platform accepts', () => {
    const r = buildRun(base)!;
    expect(Object.keys(r.meta).sort()).toEqual(['duration_ms', 'mode']);
    expect(r.meta.mode.length).toBeLessThanOrEqual(24);
    expect(JSON.stringify(r.meta).length).toBeLessThan(384);
    expect(JSON.stringify(r.stats).length).toBeLessThan(512);
  });
});

describe('clampInt and levelInfo (R13)', () => {
  it('clampInt floors and clamps', () => {
    expect(clampInt(5.9, 0, 10)).toBe(5);
    expect(clampInt(-1, 0, 10)).toBe(0);
    expect(clampInt(11, 0, 10)).toBe(10);
    expect(clampInt('x', 2, 10)).toBe(2);
  });

  it('level is floor(xp / XP_PER_LEVEL) + 1', () => {
    expect(levelInfo(0)).toEqual({ level: 1, xp: 0, into: 0, toNext: XP_PER_LEVEL });
    expect(levelInfo(XP_PER_LEVEL - 1).level).toBe(1);
    expect(levelInfo(XP_PER_LEVEL).level).toBe(2);
    expect(levelInfo(XP_PER_LEVEL * 3 + 250)).toEqual({ level: 4, xp: XP_PER_LEVEL * 3 + 250, into: 250, toNext: XP_PER_LEVEL - 250 });
  });

  it('bad XP reads as zero, and toNext is always between 1 and a full level', () => {
    for (const bad of [undefined, null, 'a', -10, Number.NaN, Number.POSITIVE_INFINITY]) expect(levelInfo(bad).level).toBe(1);
    fc.assert(fc.property(fc.double(), (xp) => { const i = levelInfo(xp); return i.toNext >= 1 && i.toNext <= XP_PER_LEVEL && i.level >= 1; }));
  });
});

describe('levelLabel', () => {
  it('reads as LEVEL n, XP and XP to the next level', () => {
    expect(levelLabel(levelInfo(0))).toBe('LEVEL 1 \u00b7 0 XP \u00b7 5,000 TO NEXT');
    expect(levelLabel(levelInfo(12_450))).toBe('LEVEL 3 \u00b7 12,450 XP \u00b7 2,550 TO NEXT');
  });
});
