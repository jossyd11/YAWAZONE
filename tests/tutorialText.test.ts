import { describe, expect, it } from 'vitest';
import { stepText } from '../src/ui/TutorialUi';
import { rebind, sanitizeBindings } from '../src/core/input/keymap';

describe('tutorial text', () => {
  const keys = sanitizeBindings(null);
  it('shows the default keys', () => {
    expect(stepText('move', keys, false)).toContain('W A S D');
    expect(stepText('dash', keys, false)).toBe('PRESS SPACE TO DASH');
  });
  it('shows a rebound key', () => {
    expect(stepText('dash', rebind(keys, 'dash', 'KeyT'), false)).toBe('PRESS T TO DASH');
  });
  it('uses touch wording on touch', () => {
    expect(stepText('fire', keys, true)).toBe('TAP FIRE');
  });
});
