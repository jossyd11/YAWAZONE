import { describe, expect, it } from 'vitest';
import { MISSION_POOL, type MissionBoard, newBoard, pickMissions, progressOf, update, type RunSnapshot } from '../src/core/run/runMissions';

const snap = (o: Partial<RunSnapshot> = {}): RunSnapshot => ({ kills: 0, tier: 0, phases: 0, dashes: 0, freed: 0, contracts: 0, powerups: 0, maruDown: false, seconds: 0, ...o });

describe('run missions', () => {
  it('picks three, one per group, the same for a seed', () => {
    const a = pickMissions(99);
    expect(a).toHaveLength(3);
    expect(pickMissions(99)).toEqual(a);
    const groups = a.map((id) => MISSION_POOL.find((m) => m.id === id)!.group);
    expect(new Set(groups).size).toBe(3);
  });
  it('seeds give variety', () => {
    const s = new Set<string>();
    for (let i = 0; i < 40; i++) s.add(pickMissions(i).join());
    expect(s.size).toBeGreaterThan(8);
  });
  it('progress is clamped to the goal', () => {
    const b = { ids: ['kills30'], done: [] as string[] };
    expect(progressOf(b, snap({ kills: 12 }))[0]).toMatchObject({ value: 12, goal: 30, done: false });
    expect(progressOf(b, snap({ kills: 99 }))[0]).toMatchObject({ value: 30, done: true });
  });
  it('a mission is reported fresh once', () => {
    let b: MissionBoard = { ids: ['tier3'], done: [] };
    let r = update(b, snap({ tier: 2 }));
    expect(r.fresh).toHaveLength(0);
    r = update(b, snap({ tier: 3 }));
    expect(r.fresh.map((f) => f.id)).toEqual(['tier3']);
    b = r.board;
    expect(update(b, snap({ tier: 4 })).fresh).toHaveLength(0);
  });
  it('a completed mission stays done even if the counter later reads lower', () => {
    const b = { ids: ['freed2'], done: ['freed2'] };
    expect(progressOf(b, snap({ freed: 0 }))[0].done).toBe(true);
  });
  it('ignores unknown ids', () => {
    expect(progressOf({ ids: ['nope'], done: [] }, snap())).toEqual([]);
    expect(newBoard(1).ids).toHaveLength(3);
  });
});
