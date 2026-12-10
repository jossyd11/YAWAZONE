import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { BOARD_POOL, SLOTS, applyRun, newBoardSlots, sanitizeSlots, type RunResult } from '../src/core/meta/board';
import { ITEMS, buy, colorOf, effectiveLevel, equip, grant, loadoutUpgrade, localRank, whyNot, type Purse } from '../src/core/meta/shop';
import { MAX_RUN_COINS, coinsForRun, defaultProgress, sanitizeProgress, settleRun, purseOf } from '../src/core/meta/progress';
import { UPGRADES } from '../src/core/run/upgrades';

const run = (o: Partial<RunResult> = {}): RunResult => ({ kills: 0, tier: 0, won: false, freed: 0, missionsDone: 0, upgradesPicked: 0, score: 0, seconds: 60, ...o });
const purse = (o: Partial<Purse> = {}): Purse => ({ coins: 0, earned: 0, owned: [], trail: null, crosshair: null, loadout: null, ...o });

describe('board', () => {
  it('starts with three different goals, the same every time', () => {
    const a = newBoardSlots(0);
    expect(a).toHaveLength(SLOTS);
    expect(new Set(a.map((s) => s.id)).size).toBe(SLOTS);
    expect(newBoardSlots(0)).toEqual(a);
  });
  it('counts across runs and pays once when a goal fills, then refills with a different goal', () => {
    const slots = [{ id: 'slayer', value: 140 }, { id: 'regular', value: 0 }, { id: 'rescuer', value: 0 }];
    const s1 = applyRun(slots, 0, run({ kills: 5 }));
    expect(s1.completed).toHaveLength(0);
    expect(s1.slots[0].value).toBe(145);
    const s2 = applyRun(s1.slots, s1.gen, run({ kills: 10 }));
    expect(s2.completed.map((c) => c.id)).toEqual(['slayer']);
    expect(s2.slots).toHaveLength(SLOTS);
    expect(s2.slots.some((x) => x.id === 'slayer')).toBe(false);
    expect(new Set(s2.slots.map((x) => x.id)).size).toBe(SLOTS);
    expect(s2.gen).toBeGreaterThan(s1.gen);
    const s3 = applyRun(s2.slots, s2.gen, run({ kills: 0 }));
    expect(s3.completed).toHaveLength(0);
  });
  it('a refill is deterministic', () => {
    const slots = [{ id: 'slayer', value: 149 }, { id: 'regular', value: 0 }, { id: 'rescuer', value: 0 }];
    expect(applyRun(slots, 3, run({ kills: 9 }))).toEqual(applyRun(slots, 3, run({ kills: 9 })));
  });
  it('repairs a bad board', () => {
    for (const bad of [null, 5, 'x', [], [null, 3], [{ id: 'nope', value: 4 }], [{ id: 'slayer', value: 1 }, { id: 'slayer', value: 2 }]]) {
      const s = sanitizeSlots(bad, 0);
      expect(s).toHaveLength(SLOTS);
      expect(new Set(s.map((x) => x.id)).size).toBe(SLOTS);
    }
    expect(sanitizeSlots([{ id: 'slayer', value: 1e9 }], 0)[0].value).toBe(149);
  });
  it('every goal is reachable by some run', () => {
    for (const t of BOARD_POOL) {
      const best = run({ kills: 999, tier: 4, won: true, freed: 4, missionsDone: 3, upgradesPicked: 4, score: 99_999 });
      expect(t.gain(best)).toBeGreaterThan(0);
    }
  });
});

describe('shop', () => {
  it('buys with coins, once, and only at the right level', () => {
    const w = purse({ coins: 200, earned: 200 });
    expect(whyNot(w, 'trail-amber', 1)).toBeNull();
    const b = buy(w, 'trail-amber', 1)!;
    expect(b.coins).toBe(140);
    expect(b.owned).toEqual(['trail-amber']);
    expect(buy(b, 'trail-amber', 1)).toBeNull();
    expect(whyNot(w, 'start-hotRounds', 1)).toBe('level');
    expect(whyNot(purse({ coins: 5 }), 'trail-amber', 1)).toBe('coins');
    expect(whyNot(w, 'nope', 5)).toBe('unknown');
  });
  it('equips only owned items of the right kind', () => {
    const w = purse({ owned: ['trail-amber'] });
    expect(equip(w, 'trail', 'trail-amber').trail).toBe('trail-amber');
    expect(equip(w, 'crosshair', 'trail-amber').crosshair).toBeNull();
    expect(equip(w, 'trail', 'trail-lime').trail).toBeNull();
    expect(equip(equip(w, 'trail', 'trail-amber'), 'trail', null).trail).toBeNull();
    expect(colorOf(equip(w, 'trail', 'trail-amber'), 'trail')).toBe(0xffb347);
    expect(colorOf(w, 'trail')).toBeNull();
  });
  it('grants once and ignores unknown ids', () => {
    expect(grant(purse(), 'xhair-lime').owned).toEqual(['xhair-lime']);
    expect(grant(grant(purse(), 'xhair-lime'), 'xhair-lime').owned).toEqual(['xhair-lime']);
    expect(grant(purse(), 'zzz').owned).toEqual([]);
  });
  it('level is the better of the OpenGame level and the local rank', () => {
    expect(localRank(0)).toBe(1);
    expect(localRank(800)).toBe(3);
    expect(effectiveLevel(0, null)).toBe(1);
    expect(effectiveLevel(0, 4)).toBe(4);
    expect(effectiveLevel(1200, 2)).toBe(4);
  });
  it('loadouts name real upgrades and need to be owned', () => {
    const ids = new Set(UPGRADES.map((u) => u.id));
    for (const it of ITEMS.filter((i) => i.kind === 'loadout')) expect(ids.has(it.upgrade as never)).toBe(true);
    expect(loadoutUpgrade({ loadout: 'start-hotRounds', owned: [] })).toBeNull();
    expect(loadoutUpgrade({ loadout: 'start-hotRounds', owned: ['start-hotRounds'] })).toBe('hotRounds');
  });
  it('item ids are unique', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
  });
});

describe('progress', () => {
  it('a run under 20 seconds pays nothing and does not count as a run', () => {
    expect(coinsForRun(run({ seconds: 5, score: 50_000, won: true }))).toBe(0);
    const s = settleRun(defaultProgress(), run({ seconds: 5, kills: 3 }));
    expect(s.progress.coins).toBe(0);
    expect(s.progress.runs).toBe(0);
  });
  it('pays by score, tier, victory and missions, capped per run', () => {
    expect(coinsForRun(run({ score: 5000, tier: 2, missionsDone: 1 }))).toBe(5 + 10 + 20 + 5);
    expect(coinsForRun(run({ score: 9e9, tier: 4, won: true, missionsDone: 3 }))).toBe(185);
    expect(185).toBeLessThanOrEqual(MAX_RUN_COINS);
  });
  it('settling adds coins, advances the board and grants an unlock for a finished goal', () => {
    const p = { ...defaultProgress(), board: [{ id: 'highroller', value: 0 }, { id: 'regular', value: 0 }, { id: 'rescuer', value: 0 }] };
    const s = settleRun(p, run({ score: 30_000, seconds: 120 }));
    expect(s.completed.map((c) => c.id)).toEqual(['highroller']);
    expect(s.progress.owned).toContain('trail-magenta');
    expect(s.progress.coins).toBe(s.runCoins + 130);
    expect(s.progress.earned).toBe(s.progress.coins);
    expect(s.progress.runs).toBe(1);
  });
  it('spending does not lower the lifetime earned', () => {
    const s = settleRun(defaultProgress(), run({ score: 40_000, seconds: 90 }));
    const w = buy(purseOf(s.progress), 'xhair-white', 1)!;
    expect(w.earned).toBe(s.progress.earned);
    expect(w.coins).toBe(s.progress.coins - 40);
  });
  it('sanitize repairs anything and never throws', () => {
    fc.assert(fc.property(fc.anything(), (raw) => {
      const p = sanitizeProgress(raw);
      return p.coins >= 0 && p.earned >= 0 && p.board.length === SLOTS && new Set(p.board.map((b) => b.id)).size === SLOTS
        && (p.trail === null || p.owned.includes(p.trail)) && (p.crosshair === null || p.owned.includes(p.crosshair)) && (p.loadout === null || p.owned.includes(p.loadout));
    }));
  });
  it('drops an equipped item that is not owned and unknown owned ids', () => {
    const p = sanitizeProgress({ owned: ['trail-amber', 'bogus', 7], trail: 'trail-lime', crosshair: 'trail-amber', coins: -5 });
    expect(p.owned).toEqual(['trail-amber']);
    expect(p.trail).toBeNull();
    expect(p.crosshair).toBeNull();
    expect(p.coins).toBe(0);
  });
});
