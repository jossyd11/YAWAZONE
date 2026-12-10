import { describe, expect, it } from 'vitest';
import { NO_EFFECTS, OFFER_SIZE, UPGRADES, activeSynergies, effectsOf, offerFor, pick, type UpgradeId } from '../src/core/run/upgrades';

describe('upgrades', () => {
  it('no picks means no change', () => {
    expect(effectsOf([])).toEqual(NO_EFFECTS);
  });
  it('a single upgrade applies its effect', () => {
    expect(effectsOf(['hotRounds']).damage).toBeCloseTo(1.15);
    expect(effectsOf(['thickSkin']).maxHpBonus).toBe(20);
    expect(effectsOf(['slipStep']).dashCooldown).toBeCloseTo(0.8);
  });
  it('a synergy adds its bonus only when both are held', () => {
    expect(activeSynergies(['hotRounds'])).toHaveLength(0);
    expect(activeSynergies(['hotRounds', 'quickTrigger']).map((s) => s.id)).toEqual(['overdrive']);
    expect(effectsOf(['hotRounds', 'quickTrigger']).damage).toBeCloseTo(1.15 * 1.1);
    expect(effectsOf(['thickSkin', 'paddedDebts']).maxHpBonus).toBe(30);
  });
  it('ignores unknown ids and repeats', () => {
    expect(effectsOf(['hotRounds', 'hotRounds', 'nope' as UpgradeId]).damage).toBeCloseTo(1.15);
    expect(pick(['hotRounds'], 'hotRounds')).toEqual(['hotRounds']);
    expect(pick([], 'nope')).toEqual([]);
    expect(pick([], 'slipStep')).toEqual(['slipStep']);
  });
  it('offers three different upgrades the player lacks, the same for the same seed', () => {
    const a = offerFor(1234, 1, ['hotRounds']);
    expect(a).toHaveLength(OFFER_SIZE);
    expect(new Set(a.map((o) => o.id)).size).toBe(OFFER_SIZE);
    expect(a.some((o) => o.id === 'hotRounds')).toBe(false);
    expect(offerFor(1234, 1, ['hotRounds'])).toEqual(a);
  });
  it('different tiers or seeds can offer different cards', () => {
    const sets = new Set<string>();
    for (let s = 0; s < 30; s++) sets.add(offerFor(s, 1, []).map((o) => o.id).join());
    expect(sets.size).toBeGreaterThan(5);
  });
  it('shows a synergy card when one is possible', () => {
    for (let s = 0; s < 60; s++) {
      const o = offerFor(s, 2, ['hotRounds']);
      // quickTrigger completes overdrive, so it is offered whenever it is not already among the three: checked via completes
      const possible = UPGRADES.some((u) => u.id === 'quickTrigger');
      expect(possible).toBe(true);
      expect(o.some((c) => c.completes.length > 0)).toBe(true);
    }
  });
  it('offers fewer than three only when fewer are left', () => {
    const all = UPGRADES.map((u) => u.id);
    expect(offerFor(1, 4, all.slice(0, 5))).toHaveLength(2);
    expect(offerFor(1, 4, all)).toHaveLength(0);
  });
});
