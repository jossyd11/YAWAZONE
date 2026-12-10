/** How leaderboard numbers and names read. Pure: no imports, no DOM. */

export type ValueFormat = 'number' | 'integer' | 'duration_ms' | 'duration_s' | 'percent' | 'distance_m';

const DASH = '\u2013';

function group(n: number, decimals: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** m:ss, or h:mm:ss from one hour. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/** A value as the board's declared format says. A value that is not a finite number reads as a dash. */
export function formatValue(value: unknown, format: string | undefined, decimals?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DASH;
  switch (format) {
    case 'integer':
      return group(Math.round(value), 0);
    case 'duration_s':
      return formatDuration(value);
    case 'duration_ms':
      return formatDuration(value / 1000);
    case 'percent':
      return `${group(value, decimals ?? 1)}%`;
    case 'distance_m':
      return `${group(value, decimals ?? 0)} m`;
    default:
      return group(value, decimals ?? (Number.isInteger(value) ? 0 : 2));
  }
}

/** The name to show for a player. A missing or blank name is "Guest". */
export function displayName(name: unknown): string {
  return typeof name === 'string' && name.trim() ? name.trim() : 'Guest';
}
