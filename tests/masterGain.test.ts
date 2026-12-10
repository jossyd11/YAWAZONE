import { describe, expect, it } from 'vitest';
import { MASTER_LEVEL, masterTarget, musicGateTarget } from '../src/core/audio/masterGain';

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
