/**
 * Run upgrades: at each tier-up the player picks 1 of 3. Pure: no DOM, no game state.
 *
 * - Every upgrade is a small multiplier or bonus. Upgrades are kept per run and never saved.
 * - Some pairs make a synergy: holding both gives an extra bonus, named on the picker.
 * - The offer is deterministic for a seed and a tier, so a Daily or a challenge shows the same three cards to
 *   every player who has made the same earlier picks.
 * - The multipliers here stack with the Daily modifiers (`RunMods`) and never replace them: the game multiplies both.
 */
import { Rng } from '../rng';

export type UpgradeId = 'hotRounds' | 'quickTrigger' | 'longStride' | 'slipStep' | 'thickSkin' | 'paddedDebts' | 'timeDividend';
export type UpgradeTag = 'firepower' | 'mobility' | 'defense' | 'time';

export interface UpgradeDef {
  readonly id: UpgradeId;
  readonly name: string;
  readonly text: string;
  readonly tag: UpgradeTag;
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'hotRounds', name: 'HOT ROUNDS', text: 'Your weapons hit 15% harder.', tag: 'firepower' },
  { id: 'quickTrigger', name: 'QUICK TRIGGER', text: 'Weapons fire 12% faster.', tag: 'firepower' },
  { id: 'longStride', name: 'LONG STRIDE', text: 'Run 8% faster on foot.', tag: 'mobility' },
  { id: 'slipStep', name: 'SLIP STEP', text: 'Dash cooldown 20% shorter.', tag: 'mobility' },
  { id: 'thickSkin', name: 'THICK SKIN', text: '+20 max health, healed now.', tag: 'defense' },
  { id: 'paddedDebts', name: 'PADDED DEBTS', text: 'Take 12% less damage.', tag: 'defense' },
  { id: 'timeDividend', name: 'TIME DIVIDEND', text: 'Time debt builds 15% slower.', tag: 'time' },
];

export interface SynergyDef {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly needs: readonly [UpgradeId, UpgradeId];
}

export const SYNERGIES: readonly SynergyDef[] = [
  { id: 'overdrive', name: 'OVERDRIVE', text: '+10% damage on top.', needs: ['hotRounds', 'quickTrigger'] },
  { id: 'ghost', name: 'GHOST', text: 'Dash cooldown 15% shorter again.', needs: ['longStride', 'slipStep'] },
  { id: 'bulwark', name: 'BULWARK', text: '+10 max health and 8% less damage taken.', needs: ['thickSkin', 'paddedDebts'] },
  { id: 'runAndGun', name: 'RUN AND GUN', text: 'Weapons fire 8% faster again.', needs: ['quickTrigger', 'longStride'] },
  { id: 'cleanBooks', name: 'CLEAN BOOKS', text: 'Time debt builds 10% slower again.', needs: ['timeDividend', 'paddedDebts'] },
];

const BY_ID: ReadonlyMap<string, UpgradeDef> = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgradeById(id: string): UpgradeDef | null {
  return BY_ID.get(id) ?? null;
}

/** The multipliers the game applies. 1 (or 0 for the health bonus) is no change. */
export interface UpgradeEffects {
  /** Multiplies the damage the player's weapons deal. */
  damage: number;
  /** Multiplies the time between shots (smaller is faster). */
  fireInterval: number;
  /** Multiplies on-foot speed. */
  speed: number;
  /** Multiplies the dash cooldown (smaller is shorter). */
  dashCooldown: number;
  /** Added to the maximum health. */
  maxHpBonus: number;
  /** Multiplies the damage the player takes. */
  damageTaken: number;
  /** Multiplies the time debt gained. */
  debtGain: number;
}

export const NO_EFFECTS: Readonly<UpgradeEffects> = Object.freeze({ damage: 1, fireInterval: 1, speed: 1, dashCooldown: 1, maxHpBonus: 0, damageTaken: 1, debtGain: 1 });

/** The synergies that the picked upgrades complete. */
export function activeSynergies(picked: readonly UpgradeId[]): SynergyDef[] {
  return SYNERGIES.filter((s) => s.needs.every((n) => picked.includes(n)));
}

/** The combined effect of the picked upgrades and the synergies they complete. Unknown ids and repeats are ignored. */
export function effectsOf(picked: readonly UpgradeId[]): UpgradeEffects {
  const have = new Set(picked.filter((id) => BY_ID.has(id)));
  const e = { ...NO_EFFECTS };
  if (have.has('hotRounds')) e.damage *= 1.15;
  if (have.has('quickTrigger')) e.fireInterval *= 0.88;
  if (have.has('longStride')) e.speed *= 1.08;
  if (have.has('slipStep')) e.dashCooldown *= 0.8;
  if (have.has('thickSkin')) e.maxHpBonus += 20;
  if (have.has('paddedDebts')) e.damageTaken *= 0.88;
  if (have.has('timeDividend')) e.debtGain *= 0.85;
  for (const s of activeSynergies([...have])) {
    switch (s.id) {
      case 'overdrive': e.damage *= 1.1; break;
      case 'ghost': e.dashCooldown *= 0.85; break;
      case 'bulwark': e.maxHpBonus += 10; e.damageTaken *= 0.92; break;
      case 'runAndGun': e.fireInterval *= 0.92; break;
      case 'cleanBooks': e.debtGain *= 0.9; break;
    }
  }
  return e;
}

export interface Offer {
  readonly id: UpgradeId;
  /** Names of the synergies this card would complete. */
  readonly completes: readonly string[];
}

export const OFFER_SIZE = 3;

/**
 * Three different upgrades the player does not have yet. If any card would complete a synergy, at least one of
 * the three does. Fewer than three come back only when fewer than three are left.
 */
export function offerFor(seed: number, tier: number, picked: readonly UpgradeId[]): Offer[] {
  const left = UPGRADES.filter((u) => !picked.includes(u.id)).map((u) => u.id);
  const rng = new Rng((seed ^ Math.imul(tier + 1, 0x9e3779b1)) >>> 0);
  // a seeded shuffle (Fisher-Yates)
  for (let i = left.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [left[i], left[j]] = [left[j], left[i]];
  }
  const completes = (id: UpgradeId): string[] => activeSynergies([...picked, id]).filter((s) => !activeSynergies(picked).includes(s)).map((s) => s.name);
  let chosen = left.slice(0, OFFER_SIZE);
  if (!chosen.some((id) => completes(id).length > 0)) {
    const syn = left.slice(OFFER_SIZE).find((id) => completes(id).length > 0);
    if (syn && chosen.length === OFFER_SIZE) chosen = [...chosen.slice(0, OFFER_SIZE - 1), syn];
  }
  return chosen.map((id) => ({ id, completes: completes(id) }));
}

/** Adds a pick. Returns the same list for an unknown id or one already held. */
export function pick(picked: readonly UpgradeId[], id: string): readonly UpgradeId[] {
  const def = BY_ID.get(id);
  if (!def || picked.includes(def.id)) return picked;
  return [...picked, def.id];
}
