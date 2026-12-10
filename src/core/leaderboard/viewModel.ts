/**
 * Turns one page of a board, as the SDK returns it, into what the screen draws. Headings, tabs and
 * formats come from the page's `shape`, never from a copy kept in the game. Pure: no imports, no DOM.
 * Types are local and structural, so this file does not depend on the SDK.
 */
import { displayName, formatValue } from './format';

export interface ShapeColumn { key: string; label: string; format?: string; sortable?: boolean; decimals?: number }
export interface ShapeVariant { key: string; label: string; values: ReadonlyArray<{ key: string; label: string }> }
export interface Shape { label?: string | null; scoreLabel?: string | null; format?: string; keep?: string; columns: readonly ShapeColumn[]; variants: readonly ShapeVariant[] }
export interface PageEntry { name: string | null; score: number; stats: Readonly<Record<string, number>>; tags: Readonly<Record<string, string>>; rank: number }
export interface PageLike { entries: readonly PageEntry[]; total: number | null; sort: string; filter: Readonly<Record<string, string>>; shape: Shape | null }

export interface HeadingView { key: string; label: string; sortable: boolean; active: boolean }
export interface TabView { key: string; label: string; active: boolean }
export interface RowView { rank: number; name: string; mine: boolean; cells: string[] }
export interface BoardView {
  headings: HeadingView[];
  tabs: TabView[];
  /** The variant the tabs filter by, or null when the board has none. */
  tabVariant: string | null;
  rows: RowView[];
  total: number | null;
  empty: boolean;
}

/** The variant drawn as tabs: `mode` when the board has it, otherwise the first variant. */
export function tabVariantOf(shape: Shape | null): ShapeVariant | null {
  if (!shape || shape.variants.length === 0) return null;
  return shape.variants.find((v) => v.key === 'mode') ?? shape.variants[0];
}

/**
 * @param myRank the rank `me()` returned for the same filter, or undefined. The player's row is marked by
 * matching it, because a hosted `top()` never sets `isMe`.
 */
export function buildBoardView(page: PageLike, myRank?: number): BoardView {
  const shape = page.shape;
  const columns = shape?.columns ?? [];
  const scoreLabel = shape?.scoreLabel ?? 'Score';

  const headings: HeadingView[] = [
    { key: 'score', label: scoreLabel, sortable: true, active: page.sort === 'score' },
    ...columns.map((c) => ({ key: c.key, label: c.label, sortable: c.sortable !== false, active: page.sort === c.key })),
  ];

  const variant = tabVariantOf(shape);
  const tabs: TabView[] = variant
    ? [
        { key: 'all', label: 'All', active: !page.filter[variant.key] },
        ...variant.values.map((v) => ({ key: v.key, label: v.label, active: page.filter[variant.key] === v.key })),
      ]
    : [];

  const rows: RowView[] = page.entries.map((e) => ({
    rank: e.rank,
    name: displayName(e.name),
    mine: myRank !== undefined && e.rank === myRank,
    cells: [
      formatValue(e.score, shape?.format),
      ...columns.map((c) => (e.stats && Object.prototype.hasOwnProperty.call(e.stats, c.key) ? formatValue(e.stats[c.key], c.format, c.decimals) : '')),
    ],
  }));

  return { headings, tabs, tabVariant: variant?.key ?? null, rows, total: page.total, empty: rows.length === 0 };
}
