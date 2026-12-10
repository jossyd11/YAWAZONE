import { describe, expect, it } from 'vitest';
import { createGameRadio } from '../src/platform/og';

describe('the real SDK radio, outside OpenGame', () => {
  it('is unavailable, so the game offers no music panel and keeps its own music', async () => {
    const r = createGameRadio();
    expect(r.view).toMatchObject({ available: false, playing: false, musicSuppressed: false, offerPlayAgain: false, nowPlaying: null });
    expect(r.mountPicker({} as HTMLElement)).toBeNull();
    expect(await r.playAgain()).toMatchObject({ ok: false, error: 'unavailable' });
    r.dispose();
  });

  it('keeps the soundtrack choice without starting anything', () => {
    const r = createGameRadio();
    r.setSoundtrack('radio');
    expect(r.view.soundtrack).toBe('radio');
    expect(r.view.musicSuppressed).toBe(false);
    r.dispose();
  });
});
