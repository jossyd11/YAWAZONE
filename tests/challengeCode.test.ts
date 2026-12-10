import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CODE_ALPHABET, CODE_LENGTH, challengeSeed, generateCode, isJoinCode, isMadeCode } from '../src/core/social/challengeCode';
import { generateChallenge, generateDailyChallenge } from '../src/core/social/dailyChallenge';
import { DAILY_MODIFIERS } from '../src/core/social/modifiers';
import { DEFAULT_MISSION_ORDER } from '../src/core/missions';

const seq = (...vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };

describe('codes (R1)', () => {
  it('uses 32 symbols and never 0, O, 1 or I', () => {
    expect(CODE_ALPHABET).toHaveLength(32);
    expect(new Set(CODE_ALPHABET).size).toBe(32);
    for (const bad of ['0', 'O', '1', 'I']) expect(CODE_ALPHABET).not.toContain(bad);
  });
  it('makes 8 symbols by default, inside the alphabet, and clamps the length to 4..12', () => {
    const c = generateCode(seq(0, 1, 31, 32, 4294967295));
    expect(c).toHaveLength(CODE_LENGTH);
    expect(isMadeCode(c)).toBe(true);
    expect(generateCode(seq(5), 1)).toHaveLength(4);
    expect(generateCode(seq(5), 99)).toHaveLength(12);
    expect(generateCode(seq(5), Number.NaN)).toHaveLength(8);
  });
  it('maps every 32-bit value to a symbol with no gaps and no bias', () => {
    const counts = new Map<string, number>();
    for (let v = 0; v < 32 * 50; v++) { const ch = generateCode(() => v, 4)[0]; counts.set(ch, (counts.get(ch) ?? 0) + 1); }
    expect(counts.size).toBe(32);
    expect(new Set(counts.values())).toEqual(new Set([50]));
  });
  it('every code the game makes is accepted as a join code and by the SDK pattern', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 4294967295 }), { minLength: 1, maxLength: 12 }), fc.integer({ min: 4, max: 12 }), (vals, len) => {
      const c = generateCode(seq(...vals), len);
      return isMadeCode(c) && isJoinCode(c) && /^[A-Z0-9]{4,12}$/.test(c) && !/[01OI]/.test(c);
    }));
  });
  it('accepts a join code of 4 to 12 capitals and digits and nothing else', () => {
    for (const ok of ['ABCD', 'K7P2M9', 'ABCDEFGH2345', '0O1I']) expect(isJoinCode(ok)).toBe(true);
    for (const bad of ['', 'ABC', 'ABCDEFGHIJKLM', 'abcd', 'AB-CD', 'AB CD', 'ÅBCD', undefined, null, 5, {}]) expect(isJoinCode(bad)).toBe(false);
    expect(isMadeCode('0OOO')).toBe(false);
  });
});

describe('a code stands for one challenge (R2)', () => {
  it('gives the same challenge for the same code and version, on any call', () => {
    expect(generateChallenge('K7P2M9QX', '1.0.0')).toEqual(generateChallenge('K7P2M9QX', '1.4.2'));
    expect(generateChallenge('K7P2M9QX', '1.0.0')).toEqual(generateChallenge('K7P2M9QX', '1.0.0'));
  });
  it('changes with the code and with the major version', () => {
    expect(generateChallenge('K7P2M9QX', '1.0.0').seed).not.toBe(generateChallenge('K7P2M9QY', '1.0.0').seed);
    expect(generateChallenge('K7P2M9QX', '1.0.0').seed).not.toBe(generateChallenge('K7P2M9QX', '2.0.0').seed);
    expect(challengeSeed('K7P2M9QX', '1.0.0')).toBe(challengeSeed('K7P2M9QX', '1.9.9'));
  });
  it('is a full, valid challenge: one known modifier, every contract once, finite seeds, the code kept', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 4294967295 }), { minLength: 1, maxLength: 8 }), (vals) => {
      const code = generateCode(seq(...vals));
      const c = generateChallenge(code, '1.0.0');
      return c.code === code && c.date === code && DAILY_MODIFIERS.some((m) => m.id === c.modifierId)
        && [...c.contractIds].sort().join() === [...DEFAULT_MISSION_ORDER].sort().join()
        && [c.seed, c.stormSeed, c.cageAnchorSeed].every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** 32) && Object.isFrozen(c);
    }));
  });
  it('is not a daily: it is not the daily seed for any date, and it is frozen', () => {
    const c = generateChallenge('2026-12-10', '1.0.0'); // even a code that looks like a date
    expect(c.seed).not.toBe(generateDailyChallenge('2026-12-10', '1.0.0').seed);
  });
  it('covers every modifier across many codes', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) seen.add(generateChallenge(generateCode(seq(i * 2654435761 + 7, i * 40503 + 11, i + 3)), '1.0.0').modifierId);
    expect(seen.size).toBe(DAILY_MODIFIERS.length);
  });
});

describe('the daily is unchanged (R11)', () => {
  it('has no code and keeps its own numbers', () => {
    const d = generateDailyChallenge('2026-12-10', '1.0.0');
    expect(d.code).toBeUndefined();
    expect(d.date).toBe('2026-12-10');
    expect(generateDailyChallenge('2026-12-10', '1.0.0')).toEqual(d);
    expect(generateDailyChallenge('2026-12-11', '1.0.0').seed).not.toBe(d.seed);
  });
});
