import { hash32, majorVersion } from './dailySeed';

/**
 * Challenge codes for "Challenge a friend". Pure.
 * A code is 4 to 12 of A-Z and 0-9 (what `og.invite.link` accepts). The ones the game makes leave out 0, O, 1 and I,
 * so they can be read aloud. A code is a seed and nothing more: not a password, and nothing private rides on it.
 */

/** 24 letters (no I, no O) and the digits 2 to 9: 32 symbols, so a random 32-bit value maps to one with no bias. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;

/** Any code a friend may open: 4 to 12 capital letters and digits. */
export function isJoinCode(s: unknown): s is string {
  return typeof s === 'string' && /^[A-Z0-9]{4,12}$/.test(s);
}

/** True for a code this game could have made (the alphabet above, 4 to 12 long). */
export function isMadeCode(s: unknown): s is string {
  return typeof s === 'string' && s.length >= 4 && s.length <= 12 && [...s].every((c) => CODE_ALPHABET.includes(c));
}

/**
 * A fresh code. `random32` returns a uniform integer in [0, 2^32), such as one value of `crypto.getRandomValues`.
 * Length is clamped to 4..12.
 */
export function generateCode(random32: () => number, length: number = CODE_LENGTH): string {
  const n = Math.min(12, Math.max(4, Math.floor(Number.isFinite(length) ? length : CODE_LENGTH)));
  let out = '';
  for (let i = 0; i < n; i++) out += CODE_ALPHABET[(random32() >>> 0) % CODE_ALPHABET.length];
  return out;
}

/** The seed a code stands for, for one game major version (a new major version may change the world). */
export function challengeSeed(code: string, gameVersion: string): number {
  return hash32(`challenge:${code}:${majorVersion(gameVersion)}`);
}
