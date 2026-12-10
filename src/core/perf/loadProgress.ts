/**
 * Progress of the files the title waits for, by bytes. Pure.
 *
 * - Each file reports `loaded` and `total` as it downloads. Before a file has reported a size it counts as
 *   `ASSUMED_BYTES`, so the bar does not start at 100% on the first small file.
 * - The fraction never goes backwards: a new file that turns up late, or a size that is larger than assumed,
 *   holds the bar where it is until real progress catches up.
 */
export const ASSUMED_BYTES = 1_000_000;

interface Entry { loaded: number; total: number; done: boolean }

export class LoadProgress {
  private readonly files = new Map<string, Entry>();
  private best = 0;
  private readonly listeners = new Set<(fraction: number) => void>();

  /** A file started downloading. */
  begin(id: string): void {
    if (!this.files.has(id)) this.files.set(id, { loaded: 0, total: ASSUMED_BYTES, done: false });
    this.emit();
  }

  /** A progress report for a file. `total` is 0 when the server did not say how big it is. */
  update(id: string, loaded: number, total: number): void {
    const e = this.files.get(id) ?? { loaded: 0, total: ASSUMED_BYTES, done: false };
    if (Number.isFinite(loaded) && loaded >= 0) e.loaded = loaded;
    if (Number.isFinite(total) && total > 0) e.total = Math.max(total, e.loaded);
    else e.total = Math.max(e.total, e.loaded);
    this.files.set(id, e);
    this.emit();
  }

  /** A file has arrived (or failed: either way the page is no longer waiting for it). */
  done(id: string): void {
    const e = this.files.get(id) ?? { loaded: 0, total: ASSUMED_BYTES, done: false };
    e.done = true;
    e.loaded = e.total = Math.max(e.total, e.loaded);
    this.files.set(id, e);
    this.emit();
  }

  /** How far along the downloads are, 0 to 1, never decreasing. */
  fraction(): number {
    let loaded = 0;
    let total = 0;
    for (const e of this.files.values()) { loaded += e.done ? e.total : Math.min(e.loaded, e.total); total += e.total; }
    const f = total > 0 ? loaded / total : 0;
    if (f > this.best) this.best = Math.min(1, f);
    return this.best;
  }

  onChange(fn: (fraction: number) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private emit(): void {
    const f = this.fraction();
    for (const fn of [...this.listeners]) fn(f);
  }
}

/** The one the game's loaders report to. */
export const loadProgress = new LoadProgress();
