/**
 * The soft-currency shop. Pure. Coins are earned only by playing; there is no real money and no chain.
 *
 * - Cosmetics change how the game looks and nothing else: the dash trail colour and the crosshair colour.
 * - A loadout item starts normal runs with one upgrade already picked. It never applies to a Daily or a challenge,
 *   so those stay level for everyone.
 * - Some items need a level. The level used is the better of the OpenGame level (when known) and a local rank that
 *   grows with the coins the player has earned, so the game works the same offline.
 */
export type ItemKind = 'trail' | 'crosshair' | 'loadout';

export interface ShopItem {
  readonly id: string;
  readonly kind: ItemKind;
  readonly name: string;
  readonly price: number;
  readonly minLevel: number;
  /** Colour for trails and crosshairs. */
  readonly color?: number;
  /** The upgrade a loadout item starts the run with. */
  readonly upgrade?: string;
  /** Not sold: a board goal gives it. */
  readonly earnOnly?: boolean;
}

export const ITEMS: readonly ShopItem[] = [
  { id: 'trail-amber', kind: 'trail', name: 'AMBER TRAIL', price: 60, minLevel: 1, color: 0xffb347 },
  { id: 'trail-magenta', kind: 'trail', name: 'MAGENTA TRAIL', price: 80, minLevel: 1, color: 0xff4fd8 },
  { id: 'trail-lime', kind: 'trail', name: 'LIME TRAIL', price: 80, minLevel: 2, color: 0x9dff4f },
  { id: 'trail-violet', kind: 'trail', name: 'VIOLET TRAIL', price: 140, minLevel: 3, color: 0xb18cff },
  { id: 'xhair-amber', kind: 'crosshair', name: 'AMBER CROSSHAIR', price: 40, minLevel: 1, color: 0xffb347 },
  { id: 'xhair-lime', kind: 'crosshair', name: 'LIME CROSSHAIR', price: 40, minLevel: 1, color: 0x9dff4f },
  { id: 'xhair-white', kind: 'crosshair', name: 'WHITE CROSSHAIR', price: 40, minLevel: 1, color: 0xffffff },
  { id: 'xhair-magenta', kind: 'crosshair', name: 'MAGENTA CROSSHAIR', price: 60, minLevel: 2, color: 0xff4fd8 },
  { id: 'start-hotRounds', kind: 'loadout', name: 'START WITH HOT ROUNDS', price: 150, minLevel: 2, upgrade: 'hotRounds' },
  { id: 'start-quickTrigger', kind: 'loadout', name: 'START WITH QUICK TRIGGER', price: 150, minLevel: 2, upgrade: 'quickTrigger' },
  { id: 'start-longStride', kind: 'loadout', name: 'START WITH LONG STRIDE', price: 150, minLevel: 2, upgrade: 'longStride' },
  { id: 'start-slipStep', kind: 'loadout', name: 'START WITH SLIP STEP', price: 150, minLevel: 2, upgrade: 'slipStep' },
  { id: 'start-thickSkin', kind: 'loadout', name: 'START WITH THICK SKIN', price: 150, minLevel: 3, upgrade: 'thickSkin' },
  { id: 'start-paddedDebts', kind: 'loadout', name: 'START WITH PADDED DEBTS', price: 150, minLevel: 3, upgrade: 'paddedDebts' },
  { id: 'start-timeDividend', kind: 'loadout', name: 'START WITH TIME DIVIDEND', price: 150, minLevel: 3, upgrade: 'timeDividend' },
];

const BY_ID: ReadonlyMap<string, ShopItem> = new Map(ITEMS.map((i) => [i.id, i]));
export function itemById(id: unknown): ShopItem | null {
  return typeof id === 'string' ? (BY_ID.get(id) ?? null) : null;
}

/** What the shop reads and changes. */
export interface Purse {
  coins: number;
  /** Coins earned over all runs (never goes down when spending). */
  earned: number;
  owned: readonly string[];
  trail: string | null;
  crosshair: string | null;
  loadout: string | null;
}

/** The local rank: 1, plus one for every 400 coins earned. */
export function localRank(earned: number): number {
  return 1 + Math.floor(Math.max(0, earned) / 400);
}

/** The level that unlocks shop items: the OpenGame level when known, or the local rank if that is higher. */
export function effectiveLevel(earned: number, ogLevel: number | null): number {
  return Math.max(localRank(earned), ogLevel ?? 0);
}

export type Refusal = 'unknown' | 'owned' | 'earn-only' | 'level' | 'coins';

/** Why the item cannot be bought now, or null if it can. */
export function whyNot(w: Purse, id: string, level: number): Refusal | null {
  const it = itemById(id);
  if (!it) return 'unknown';
  if (w.owned.includes(id)) return 'owned';
  if (it.earnOnly) return 'earn-only';
  if (level < it.minLevel) return 'level';
  if (w.coins < it.price) return 'coins';
  return null;
}

export function buy(w: Purse, id: string, level: number): Purse | null {
  if (whyNot(w, id, level) !== null) return null;
  const it = itemById(id)!;
  return { ...w, coins: w.coins - it.price, owned: [...w.owned, id] };
}

/** Gives an item without a price (a board reward). Does nothing for an unknown id or one already owned. */
export function grant(w: Purse, id: string): Purse {
  if (!itemById(id) || w.owned.includes(id)) return w;
  return { ...w, owned: [...w.owned, id] };
}

/** Equips an owned item in its slot. Passing `null` as the id for a kind clears that slot. */
export function equip(w: Purse, kind: ItemKind, id: string | null): Purse {
  if (id !== null) {
    const it = itemById(id);
    if (!it || it.kind !== kind || !w.owned.includes(id)) return w;
  }
  if (kind === 'trail') return { ...w, trail: id };
  if (kind === 'crosshair') return { ...w, crosshair: id };
  return { ...w, loadout: id };
}

/** The colour of the equipped trail or crosshair, or null for the default. */
export function colorOf(w: Pick<Purse, 'trail' | 'crosshair'>, kind: 'trail' | 'crosshair'): number | null {
  const it = itemById(kind === 'trail' ? w.trail : w.crosshair);
  return it?.color ?? null;
}

/** The upgrade id the equipped loadout starts a normal run with. */
export function loadoutUpgrade(w: Pick<Purse, 'loadout' | 'owned'>): string | null {
  if (!w.loadout || !w.owned.includes(w.loadout)) return null;
  return itemById(w.loadout)?.upgrade ?? null;
}
