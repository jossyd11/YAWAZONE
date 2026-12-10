import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OG_PREF_KEY } from '../src/ui/OgToggle';

/** R6: the OG's recipe, and anything built from it, is never stored, sent to a server, put in an event or shared. */
const OG_FILES = ['src/render/og/OgCompanion.ts', 'src/render/og/ogModel.js', 'src/ui/OgPortrait.ts', 'src/core/og/companionFollow.ts'];

function all(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? all(p) : /\.(ts|js)$/.test(p) ? [p] : []; });
}
const src = (f: string) => readFileSync(f, 'utf8');

describe('the OG is never stored or sent (R6)', () => {
  it('the OG modules use no storage, network or beacon', () => {
    for (const f of OG_FILES) {
      expect(src(f), f).not.toMatch(/localStorage|sessionStorage|indexedDB|caches\.|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|postMessage|RTCPeerConnection/);
    }
  });

  it('the toggle saves only its own on/off key, as 1 or 0', () => {
    const t = src('src/ui/OgToggle.ts');
    expect(OG_PREF_KEY).toBe('chagy.og');
    const writes = [...t.matchAll(/setItem\(([^)]*)\)/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
    expect(writes).toEqual(["OG_PREF_KEY, on ? '1' : '0'"]);
  });

  it('no event or social call is given an avatar, look, recipe or portrait', () => {
    for (const f of all('src')) {
      for (const line of src(f).split('\n')) {
        if (/\.track\(|navigator\.share|clipboard|shareFlow|encodeShareCode/.test(line)) {
          expect(line, `${f}: ${line.trim()}`).not.toMatch(/avatar|\blook\b|recipe|portrait/i);
        }
      }
    }
  });

  it('the share code and daily summary carry nothing about the OG', () => {
    for (const f of ['src/core/social/shareCode.ts', 'src/core/social/runSummary.ts']) {
      expect(src(f), f).not.toMatch(/avatar|recipe|portrait/i);
    }
  });

  it('the only place that reads the avatar from the SDK is src/platform/og.ts', () => {
    const readers = all('src').filter((f) => /\b(watchAvatar|readAvatar|portraitUrl)\(|player\.avatar\b/.test(src(f)));
    expect(readers.map((f) => f.replace(/\\/g, '/'))).toEqual(['src/platform/og.ts']);
  });
});
