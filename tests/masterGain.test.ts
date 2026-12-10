import { describe, expect, it } from 'vitest';
import { MASTER_LEVEL, MUSIC_BASE, SFX_BASE, busLevel, masterTarget, musicGateTarget } from '../src/core/audio/masterGain';

describe('masterTarget', () => {
  it('is the normal level only when neither the player nor the host page has muted', () => {
    expect(masterTarget(false, false)).toBe(MASTER_LEVEL);
    expect(masterTarget(true, false)).toBe(0);
    expect(masterTarget(false, true)).toBe(0);
    expect(masterTarget(true, true)).toBe(0);
  });

  it('keeps the level the game used before this change', () => {
    expect(MASTER_LEVEL).toBe(0.7);
  });

  it('returns to the player setting when the host unmutes', () => {
    // player has the sound on: host mute silences, host unmute restores it
    expect(masterTarget(false, true)).toBe(0);
    expect(masterTarget(false, false)).toBe(MASTER_LEVEL);
    // player has the sound off: host unmute must NOT turn it on
    expect(masterTarget(true, false)).toBe(0);
  });
});

describe('musicGateTarget (R6)', () => {
  it('is closed only while the music is suppressed', () => {
    expect(musicGateTarget(true)).toBe(0);
    expect(musicGateTarget(false)).toBe(1);
  });
});

describe('busLevel (A2)', () => {
  it('keeps the game\'s own mix at full volume and scales it down', () => {
    expect(busLevel(SFX_BASE, 1)).toBe(0.8);
    expect(busLevel(MUSIC_BASE, 1)).toBe(0.5);
    expect(busLevel(MUSIC_BASE, 0)).toBe(0);
    expect(busLevel(MUSIC_BASE, 0.5)).toBe(0.25);
  });
  it('clamps the volume and reads a bad one as full', () => {
    expect(busLevel(1, 5)).toBe(1);
    expect(busLevel(1, -2)).toBe(0);
    expect(busLevel(1, Number.NaN)).toBe(1);
    expect(busLevel(1, Infinity)).toBe(1);
  });
  it('never makes a bus louder than its base', () => {
    for (const v of [-1, 0, 0.3, 1, 2, Number.NaN]) expect(busLevel(MUSIC_BASE, v)).toBeLessThanOrEqual(MUSIC_BASE);
  });
});
