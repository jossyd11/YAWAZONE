import { describe, expect, it } from 'vitest';
import { ogPortraitUrl, parseAvatar, watchPlayerAvatar } from '../src/platform/og';

describe('og avatar wrappers (R1, R5)', () => {
  it('gives no portrait when there is no OG', () => {
    expect(ogPortraitUrl(null, 64)).toBeNull();
    expect(ogPortraitUrl(undefined, 128)).toBeNull();
    expect(ogPortraitUrl(parseAvatar(null), 64)).toBeNull();
  });

  it('reads no OG from a guest, a preview or a malformed recipe', () => {
    expect(parseAvatar(null)).toBeNull();
    expect(parseAvatar({})).toBeNull();
    expect(parseAvatar({ look: '' })).toBeNull();
    expect(parseAvatar({ look: 'not a recipe' })).toBeNull();
  });

  it('builds a dark-theme portrait address from the look alone, at the size asked for', () => {
    const avatar = parseAvatar({ look: 'panda.dots.tangerine.crown', character: 'c4.classic.regular.hoodie.jeans.cape-watch.retro.avatar.avatar.avatar.avatar' });
    expect(avatar).not.toBeNull();
    for (const size of [64, 128, 256, 512] as const) {
      const url = ogPortraitUrl(avatar, size)!;
      expect(url.startsWith('https://opengame.io/api/avatars/panda.dots.tangerine.crown/portrait?')).toBe(true);
      expect(url).toContain(`size=${size}`);
      expect(url).toContain('theme=dark');
      // SDK 0.5.1 writes v=1; the API redirects an older version to the current one
      expect(url).toMatch(/[&?]v=\d+/);
      // the outfit is not in the address: only the look is
      expect(url).not.toContain('hoodie');
    }
  });

  it('names the parts of the head and outfit, and keeps an unknown outfit version as null', () => {
    const a = parseAvatar({ look: 'circle.classic.white', character: 'c4.classic.regular.hoodie.jeans.cape-watch.retro.avatar.avatar.avatar.avatar' })!;
    expect(a.head).toMatchObject({ shape: 'circle', eyes: 'classic', color: 'white' });
    expect(a.outfit).toMatchObject({ body: 'classic', legs: 'regular', shirt: 'hoodie', bottoms: 'jeans' });
    const headOnly = parseAvatar({ look: 'circle.classic.white' })!;
    expect(headOnly.outfit).toBeNull();
    const future = parseAvatar({ look: 'circle.classic.white', character: 'c99.whatever' })!;
    expect(future.outfit).toBeNull();
  });

  it('calls a watcher once with null for a player with no OG, and returns an unsubscribe', () => {
    const seen: Array<unknown> = [];
    const stop = watchPlayerAvatar((a) => seen.push(a));
    expect(seen).toEqual([null]);
    expect(typeof stop).toBe('function');
    stop();
  });
});
