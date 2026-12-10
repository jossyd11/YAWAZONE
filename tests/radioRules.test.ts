import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { musicSuppressed, nowPlayingLine, parseSoundtrack, RADIO_THEME, shouldOfferPlayAgain, SOUNDTRACK_KEY } from '../src/core/radio/radioRules';

describe('soundtrack choice (R3)', () => {
  it('is Original unless the saved value is exactly radio', () => {
    expect(parseSoundtrack(null)).toBe('original');
    expect(parseSoundtrack(undefined)).toBe('original');
    expect(parseSoundtrack('')).toBe('original');
    expect(parseSoundtrack('original')).toBe('original');
    expect(parseSoundtrack('RADIO')).toBe('original');
    expect(parseSoundtrack('radio')).toBe('radio');
    fc.assert(fc.property(fc.anything(), (v) => ['original', 'radio'].includes(parseSoundtrack(v))));
  });
  it('is saved under one named key', () => {
    expect(SOUNDTRACK_KEY).toBe('chagy.soundtrack');
  });
});

describe('musicSuppressed (R6, R11)', () => {
  it('is true only for OG Radio, available and playing', () => {
    for (const soundtrack of ['original', 'radio'] as const) for (const available of [false, true]) for (const playing of [false, true]) {
      expect(musicSuppressed(soundtrack, available, playing)).toBe(soundtrack === 'radio' && available && playing);
    }
  });
  it('never silences the game when the radio is unavailable or the soundtrack is Original', () => {
    expect(musicSuppressed('radio', false, true)).toBe(false);
    expect(musicSuppressed('original', true, true)).toBe(false);
  });
});

describe('nowPlayingLine (R8)', () => {
  it('uses the attribution when there is one', () => {
    expect(nowPlayingLine({ title: 'Cartridge Dawn', stationName: 'OG Pixel Radio', attribution: 'Cartridge Dawn, OG Pixel Radio, OpenGame' })).toBe('Cartridge Dawn, OG Pixel Radio, OpenGame');
  });
  it('falls back to title and station, then to what exists', () => {
    expect(nowPlayingLine({ title: 'A', stationName: 'B', attribution: '' })).toBe('A, B');
    expect(nowPlayingLine({ title: 'A' })).toBe('A');
    expect(nowPlayingLine({ stationName: 'B' })).toBe('B');
  });
  it('is null when there is nothing to say', () => {
    expect(nowPlayingLine(null)).toBeNull();
    expect(nowPlayingLine(undefined)).toBeNull();
    expect(nowPlayingLine({})).toBeNull();
    expect(nowPlayingLine({ title: '   ', attribution: '\n\t' })).toBeNull();
    expect(nowPlayingLine({ title: 5, attribution: {} })).toBeNull();
  });
  it('strips control characters, collapses spaces and cuts long lines', () => {
    expect(nowPlayingLine({ attribution: 'A\u0000B\n  C\u007f' })).toBe('A B C');
    const long = nowPlayingLine({ attribution: 'x'.repeat(500) })!;
    expect(long.length).toBeLessThanOrEqual(90);
    expect(long.endsWith('\u2026')).toBe(true);
  });
  it('never returns control characters or an over-long line, for any input', () => {
    fc.assert(fc.property(fc.anything(), fc.anything(), fc.anything(), (a, t, s) => {
      const line = nowPlayingLine({ attribution: a, title: t, stationName: s });
      return line === null || (line.length <= 90 && !/[\u0000-\u001f\u007f]/.test(line) && line.length > 0);
    }));
  });
});

describe('shouldOfferPlayAgain (R7)', () => {
  const base = { soundtrack: 'radio' as const, available: true, wasPlayingBeforeMute: true, hostMuted: false, playing: false };
  it('offers it once the game is unmuted, if the radio had been playing and is not now', () => {
    expect(shouldOfferPlayAgain(base)).toBe(true);
  });
  it('does not offer it while still muted, if it is playing, or if it was not playing', () => {
    expect(shouldOfferPlayAgain({ ...base, hostMuted: true })).toBe(false);
    expect(shouldOfferPlayAgain({ ...base, playing: true })).toBe(false);
    expect(shouldOfferPlayAgain({ ...base, wasPlayingBeforeMute: false })).toBe(false);
  });
  it('does not offer it for the Original soundtrack or an unavailable radio', () => {
    expect(shouldOfferPlayAgain({ ...base, soundtrack: 'original' })).toBe(false);
    expect(shouldOfferPlayAgain({ ...base, available: false })).toBe(false);
  });
});

describe('picker theme', () => {
  it('uses the art-direction palette', () => {
    const art = readFileSync('.kiro/steering/art-direction.md', 'utf8').toLowerCase();
    expect(art).toContain(RADIO_THEME.accent);          // teal
    expect(art).toContain('#05070d');                    // void
    expect(RADIO_THEME.accentText).toBe('#05070d');
  });
});
