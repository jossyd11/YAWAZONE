import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { PROFILE_KEY, PROFILE_VERSION, defaultProfile, loadProfile, parseProfile, saveProfile, serializeProfile, shakeEnabled, type StorageLike } from '../src/core/profile/profile';
import { DEFAULT_BINDINGS, isAllowedKey } from '../src/core/input/keymap';

const mem = (initial: Record<string, string> = {}) => { const data = { ...initial }; const s: StorageLike & { data: Record<string, string> } = { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } }; return s; };

describe('defaults (A1)', () => {
  it('leave the game sounding and behaving as before', () => {
    const d = defaultProfile();
    expect(d.v).toBe(PROFILE_VERSION);
    expect(d.volume).toEqual({ master: 1, music: 1, sfx: 1 });
    expect(d.shake).toBeNull();
    expect(d.keys).toEqual(DEFAULT_BINDINGS);
    expect(d.tutorialDone).toBe(false);
  });
});

describe('reading never throws and keeps what is known (A1)', () => {
  it('gives the defaults for missing, empty, broken or oversized saves', () => {
    for (const bad of [null, undefined, '', '{', 'null', '[]', '5', '"x"', 'x'.repeat(25_000), JSON.stringify({ v: 1 }).padEnd(30_000, ' ')]) expect(parseProfile(bad)).toEqual(defaultProfile());
  });
  it('keeps known fields from a good save', () => {
    const p = parseProfile(JSON.stringify({ v: 1, volume: { master: 0.4, music: 0.2, sfx: 0.9 }, shake: false, keys: { dash: 'KeyJ' }, tutorialDone: true }));
    expect(p.volume).toEqual({ master: 0.4, music: 0.2, sfx: 0.9 });
    expect(p.shake).toBe(false);
    expect(p.keys.dash).toBe('KeyJ');
    expect(p.tutorialDone).toBe(true);
  });
  it('clamps volume and ignores bad values field by field, keeping the rest', () => {
    const p = parseProfile({ v: 1, volume: { master: 5, music: -3, sfx: 'loud' }, shake: 'yes', tutorialDone: 'true', keys: 'x' });
    expect(p.volume).toEqual({ master: 1, music: 0, sfx: 1 });
    expect(p.shake).toBeNull();
    expect(p.tutorialDone).toBe(false);
    expect(p.keys).toEqual(DEFAULT_BINDINGS);
    expect(parseProfile({ volume: { master: Number.NaN, music: Infinity } }).volume).toEqual({ master: 1, music: 1, sfx: 1 });
  });
  it('is always a valid profile for any input', () => {
    fc.assert(fc.property(fc.anything(), (raw) => {
      const p = parseProfile(raw);
      return p.v === PROFILE_VERSION && Object.values(p.volume).every((x) => x >= 0 && x <= 1) && (p.shake === null || typeof p.shake === 'boolean')
        && Object.values(p.keys).every(isAllowedKey) && new Set(Object.values(p.keys)).size === Object.keys(p.keys).length && typeof p.tutorialDone === 'boolean';
    }));
  });
});

describe('migration (A1)', () => {
  it('reads a save with no version (older) and a save from a newer version without losing known fields', () => {
    expect(parseProfile({ volume: { master: 0.5, music: 1, sfx: 1 }, tutorialDone: true }).volume.master).toBe(0.5);
    const newer = parseProfile({ v: 7, volume: { master: 0.3, music: 1, sfx: 1 }, shake: true, progress: { shards: 40 } });
    expect(newer.volume.master).toBe(0.3);
    expect(newer.shake).toBe(true);
    expect(newer.v).toBe(PROFILE_VERSION);
  });
  it('treats a bad version number as unversioned', () => {
    for (const v of [-1, 1.5, 'one', null, Number.NaN]) expect(parseProfile({ v, volume: { master: 0.6, music: 1, sfx: 1 } }).volume.master).toBe(0.6);
  });
});

describe('the OG is never stored (A1)', () => {
  const recipe = { avatar: { look: 'panda.dots.tangerine.crown', character: 'c4.classic' }, look: 'panda.dots.tangerine', character: 'c4.x', recipe: 'x', portrait: 'https://opengame.io/api/avatars/x' };
  it('drops every unknown field on read, so it cannot be written back', () => {
    const p = parseProfile({ v: 1, ...recipe, volume: { master: 0.5, music: 1, sfx: 1, avatar: 'secret' } });
    const text = serializeProfile(p);
    for (const word of ['panda', 'tangerine', 'avatar', 'look', 'character', 'portrait', 'opengame', 'recipe', 'secret']) expect(text).not.toContain(word);
  });
  it('writes only the six known top-level fields', () => {
    expect(Object.keys(JSON.parse(serializeProfile(defaultProfile()))).sort()).toEqual(['keys', 'progress', 'shake', 'tutorialDone', 'v', 'volume']);
  });
  it('saves a clean profile even when handed one with extra fields', () => {
    const s = mem();
    const dirty = { ...defaultProfile(), avatar: { look: 'panda.dots.tangerine' } } as never;
    expect(saveProfile(s, dirty)).toBe(true);
    expect(s.data[PROFILE_KEY]).not.toContain('panda');
  });
});

describe('load and save', () => {
  it('round-trips', () => {
    const s = mem();
    const p = { ...defaultProfile(), volume: { master: 0.25, music: 0.5, sfx: 0.75 }, shake: false, tutorialDone: true };
    saveProfile(s, p);
    expect(loadProfile(s)).toEqual(p);
  });
  it('survives storage that throws or is missing', () => {
    const broken: StorageLike = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    expect(loadProfile(broken)).toEqual(defaultProfile());
    expect(saveProfile(broken, defaultProfile())).toBe(false);
    expect(loadProfile(null)).toEqual(defaultProfile());
    expect(saveProfile(null, defaultProfile())).toBe(false);
  });
  it('an unreadable save is replaced by defaults, not crashed on', () => {
    expect(loadProfile(mem({ [PROFILE_KEY]: '{{{{' }))).toEqual(defaultProfile());
  });
});

describe('screen shake setting (A5)', () => {
  it('follows the operating system until the player chooses', () => {
    expect(shakeEnabled({ shake: null }, false)).toBe(true);
    expect(shakeEnabled({ shake: null }, true)).toBe(false);
  });
  it('is the player\'s choice once they make one', () => {
    for (const os of [true, false]) { expect(shakeEnabled({ shake: true }, os)).toBe(true); expect(shakeEnabled({ shake: false }, os)).toBe(false); }
  });
});
