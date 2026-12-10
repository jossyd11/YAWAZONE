import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { friendlyMessage, GENERIC_MESSAGE, OG_ERROR_CODES } from '../src/core/platform/ogMessages';

/** Codes in the SDK's own error table (the block between the errors:start and errors:end markers). */
function documentedCodes(): string[] {
  const md = readFileSync('node_modules/@opengamehq/sdk/AGENTS.md', 'utf8');
  const block = md.split('<!-- errors:start -->')[1]?.split('<!-- errors:end -->')[0] ?? '';
  return [...block.matchAll(/^\| `([a-z_]+)` \|/gm)].map((m) => m[1]);
}

describe('friendlyMessage', () => {
  it('reads a non-empty table from the installed SDK', () => {
    expect(documentedCodes().length).toBeGreaterThan(20);
  });

  it('has a message for every code the installed SDK documents', () => {
    const missing = documentedCodes().filter((c) => !OG_ERROR_CODES.includes(c as never));
    expect(missing).toEqual([]);
  });

  it('has no message for a code the SDK no longer documents', () => {
    const documented = new Set(documentedCodes());
    expect(OG_ERROR_CODES.filter((c) => !documented.has(c))).toEqual([]);
  });

  it('gives a short plain sentence with no code, underscore or technical word', () => {
    for (const code of OG_ERROR_CODES) {
      const m = friendlyMessage(code);
      expect(m.length).toBeGreaterThan(0);
      expect(m.length).toBeLessThanOrEqual(60);
      expect(m).toMatch(/[.]$/);
      // a multi-word code such as rate_limited must never leak; single words ("muted") are plain English
      if (code.includes('_')) expect(m).not.toContain(code);
      expect(m).not.toMatch(/_|error|exception|undefined|null|\d{3}/i);
    }
  });

  it('says the score was not saved for every score and board error', () => {
    for (const code of ['invalid_board', 'board_unavailable', 'invalid_score', 'invalid_meta', 'invalid_run', 'invalid_manifest']) {
      expect(friendlyMessage(code)).toBe('Score not saved. Keep playing.');
    }
  });

  it('falls back for unknown codes and never throws on any input', () => {
    expect(friendlyMessage('brand_new_code')).toBe(GENERIC_MESSAGE);
    expect(friendlyMessage(undefined)).toBe(GENERIC_MESSAGE);
    expect(friendlyMessage('__proto__')).toBe(GENERIC_MESSAGE);
    expect(friendlyMessage('constructor')).toBe(GENERIC_MESSAGE);
    fc.assert(fc.property(fc.anything(), (v) => typeof friendlyMessage(v) === 'string' && friendlyMessage(v).length > 0));
  });
});
