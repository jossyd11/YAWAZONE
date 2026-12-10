import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { displayName, formatDuration, formatValue } from '../src/core/leaderboard/format';
import { buildBoardView, tabVariantOf, type PageLike, type Shape } from '../src/core/leaderboard/viewModel';

const shape: Shape = {
  label: 'Top runs',
  scoreLabel: 'Score',
  format: 'integer',
  keep: 'runs',
  columns: [
    { key: 'kills', label: 'Hostiles down', format: 'integer' },
    { key: 'time', label: 'Time', format: 'duration_s' },
    { key: 'note', label: 'Note', format: 'integer', sortable: false },
  ],
  variants: [{ key: 'mode', label: 'Mode', values: [{ key: 'standard', label: 'Standard' }, { key: 'daily', label: 'Daily' }] }],
};

const page = (over: Partial<PageLike> = {}): PageLike => ({
  entries: [
    { name: 'kai', score: 12345, stats: { kills: 40, time: 215 }, tags: { mode: 'standard' }, rank: 1 },
    { name: null, score: 900, stats: { kills: 3 }, tags: {}, rank: 2 },
    { name: '   ', score: 5, stats: {}, tags: {}, rank: 3 },
  ],
  total: 3,
  sort: 'score',
  filter: {},
  shape,
  ...over,
});

describe('formatValue (R10)', () => {
  it('formats integers with grouping', () => {
    expect(formatValue(1234567, 'integer')).toBe('1,234,567');
    expect(formatValue(41.6, 'integer')).toBe('42');
  });
  it('formats durations as m:ss and h:mm:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(215)).toBe('3:35');
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(7200)).toBe('2:00:00');
    expect(formatValue(215, 'duration_s')).toBe('3:35');
    expect(formatValue(215000, 'duration_ms')).toBe('3:35');
  });
  it('formats percent, distance and plain numbers', () => {
    expect(formatValue(13, 'percent')).toBe('13.0%');
    expect(formatValue(13.04, 'percent', 2)).toBe('13.04%');
    expect(formatValue(1200, 'distance_m')).toBe('1,200 m');
    expect(formatValue(3, 'number')).toBe('3');
    expect(formatValue(3.14159, 'number')).toBe('3.14');
    expect(formatValue(7, 'something_new')).toBe('7');
  });
  it('reads a value that is not a finite number as a dash, and never throws', () => {
    for (const bad of [undefined, null, 'x', Number.NaN, Number.POSITIVE_INFINITY, {}]) expect(formatValue(bad, 'integer')).toBe('\u2013');
    fc.assert(fc.property(fc.anything(), fc.string(), (v, f) => typeof formatValue(v, f) === 'string'));
  });
});

describe('displayName (R11)', () => {
  it('shows the name, or Guest when there is none', () => {
    expect(displayName('kai')).toBe('kai');
    expect(displayName(' kai ')).toBe('kai');
    expect(displayName(null)).toBe('Guest');
    expect(displayName(undefined)).toBe('Guest');
    expect(displayName('')).toBe('Guest');
    expect(displayName('   ')).toBe('Guest');
    expect(displayName(42)).toBe('Guest');
  });
});

describe('buildBoardView (R9, R10, R11)', () => {
  it('draws headings from the shape, with the score label first', () => {
    const v = buildBoardView(page());
    expect(v.headings.map((h) => h.label)).toEqual(['Score', 'Hostiles down', 'Time', 'Note']);
    expect(v.headings.map((h) => h.key)).toEqual(['score', 'kills', 'time', 'note']);
  });

  it('follows a renamed board: a different shape gives different headings and no copy is kept', () => {
    const v = buildBoardView(page({ shape: { ...shape, scoreLabel: 'XP', columns: [{ key: 'runs', label: 'Runs', format: 'integer' }] } }));
    expect(v.headings.map((h) => h.label)).toEqual(['XP', 'Runs']);
  });

  it('marks sortable and the active sort', () => {
    const v = buildBoardView(page({ sort: 'time' }));
    expect(v.headings.find((h) => h.key === 'time')).toMatchObject({ sortable: true, active: true });
    expect(v.headings.find((h) => h.key === 'score')!.active).toBe(false);
    expect(v.headings.find((h) => h.key === 'note')!.sortable).toBe(false);
  });

  it('draws one tab per mode plus All, from the shape, and marks the filtered one', () => {
    expect(buildBoardView(page()).tabs).toEqual([
      { key: 'all', label: 'All', active: true },
      { key: 'standard', label: 'Standard', active: false },
      { key: 'daily', label: 'Daily', active: false },
    ]);
    const v = buildBoardView(page({ filter: { mode: 'daily' } }));
    expect(v.tabs.find((t) => t.active)!.key).toBe('daily');
    expect(v.tabVariant).toBe('mode');
  });

  it('has no tabs when the board has no variant or no shape', () => {
    expect(buildBoardView(page({ shape: { ...shape, variants: [] } })).tabs).toEqual([]);
    const v = buildBoardView(page({ shape: null }));
    expect(v.tabs).toEqual([]);
    expect(v.headings.map((h) => h.label)).toEqual(['Score']);
    expect(tabVariantOf(null)).toBeNull();
  });

  it('formats cells by column format and leaves a missing stat blank', () => {
    const v = buildBoardView(page());
    expect(v.rows[0].cells).toEqual(['12,345', '40', '3:35', '']);
    expect(v.rows[1].cells).toEqual(['900', '3', '', '']);
  });

  it('shows Guest for a missing or blank name', () => {
    const v = buildBoardView(page());
    expect(v.rows.map((r) => r.name)).toEqual(['kai', 'Guest', 'Guest']);
  });

  it('marks the player by matching the rank from me(), and ignores isMe', () => {
    const withIsMe = page({ entries: [{ name: 'a', score: 2, stats: {}, tags: {}, rank: 1, isMe: true } as never, { name: 'b', score: 1, stats: {}, tags: {}, rank: 2 }] });
    expect(buildBoardView(withIsMe, 2).rows.map((r) => r.mine)).toEqual([false, true]);
    expect(buildBoardView(withIsMe).rows.map((r) => r.mine)).toEqual([false, false]);
    expect(buildBoardView(withIsMe, 99).rows.some((r) => r.mine)).toBe(false);
  });

  it('reports an empty board and keeps the total', () => {
    const v = buildBoardView(page({ entries: [], total: 0 }));
    expect(v.empty).toBe(true);
    expect(v.total).toBe(0);
    expect(buildBoardView(page()).empty).toBe(false);
  });
});
