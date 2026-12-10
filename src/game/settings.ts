import { defaultProfile, loadProfile, saveProfile, type Profile, type StorageLike } from '../core/profile/profile';

/**
 * The player's saved settings in memory, with one place that saves them and tells listeners.
 * Storage that refuses (private mode, a full disk) only means the choices last for this visit.
 */
export class SettingsStore {
  private current: Profile;
  private readonly listeners = new Set<(p: Profile) => void>();

  constructor(private readonly storage: StorageLike | null) {
    this.current = loadProfile(storage);
  }

  get profile(): Profile {
    return this.current;
  }

  /** Calls `fn` now and after every change. */
  onChange(fn: (p: Profile) => void): () => void {
    this.listeners.add(fn);
    fn(this.current);
    return () => { this.listeners.delete(fn); };
  }

  /** Changes some fields, saves, and tells listeners. */
  update(patch: Partial<Omit<Profile, 'v'>>): void {
    this.current = { ...this.current, ...patch };
    saveProfile(this.storage, this.current);
    for (const fn of [...this.listeners]) {
      try { fn(this.current); } catch { /* a listener's bug must not stop the others */ }
    }
  }

  /** Back to the defaults for one group, keeping the rest. */
  resetKeys(): void {
    this.update({ keys: defaultProfile().keys });
  }
}
