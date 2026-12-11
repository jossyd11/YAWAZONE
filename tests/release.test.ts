import { describe, expect, it } from 'vitest';
import { LIMITS, classifyFinding, errorAdvice, findingKey, parseCliJson, renderReport, sizeReport, splitKnown, stripHash, type Finding } from '../scripts/lib/release.mjs';
import { checkReferences, findBareImports, findIceTerms, lintFileNames, markupReferences, resolveRef, sourceReferences, staticBuildProblems } from '../scripts/lib/preempt.mjs';

const finding = (o: Partial<Finding> = {}): Finding => ({ release: null, check: 'outbound-origin', checkVersion: 'packaging@1', state: 'inconclusive', certainty: 'heuristic', fault: 'game', evidence: { observed: 'about.html line 33 reaches threejs.org.', file: 'about.html:33' }, fix: 'f', verify: 'opengame deploy', retry: 'now', ...o });

describe('repair loop (P: fault and certainty)', () => {
  it('a certain game fault: change the game and run verify', () => {
    const c = classifyFinding(finding({ certainty: 'certain', state: 'failed', verify: 'npm run build' }));
    expect(c.action).toBe('fix-game'); expect(c.editAllowed).toBe(true); expect(c.text).toContain('npm run build');
  });
  it('a heuristic game fault: read the evidence first', () => {
    expect(classifyFinding(finding()).action).toBe('read-evidence');
  });
  it('a platform fault never allows editing, and says to follow retry', () => {
    const c = classifyFinding(finding({ fault: 'platform', retry: 'later', retryAfterSeconds: 30, certainty: 'certain' }));
    expect(c.action).toBe('platform-retry'); expect(c.editAllowed).toBe(false); expect(c.text).toMatch(/retry: later after 30s/);
  });
  it('an unknown fault waits and never allows editing', () => {
    const c = classifyFinding(finding({ fault: 'unknown' }));
    expect(c.action).toBe('wait'); expect(c.editAllowed).toBe(false);
  });
});

describe('errors and retry advice', () => {
  it('upload_restarted, deploy_day_limited and upload_expired point to next or a fresh idempotency key', () => {
    for (const code of ['upload_restarted', 'deploy_day_limited', 'upload_expired']) {
      const a = errorAdvice({ code, next: 'opengame deploy . --resume' }, 5);
      expect(a.action).toBe('follow-next'); expect(a.text).toContain('--idempotency-key'); expect(a.text).toContain('opengame deploy . --resume');
    }
  });
  it('exit 5 is the platform: no edits; exit 4 waits; exit 3 signs in; exit 1 fixes the game', () => {
    expect(errorAdvice({ code: 'x', retryAfterSeconds: 20 }, 5)).toMatchObject({ action: 'platform-retry' });
    expect(errorAdvice({ code: 'x', retryAfterSeconds: 20 }, 5).text).toContain('Do not edit the game');
    expect(errorAdvice({ code: 'x' }, 4).action).toBe('wait');
    expect(errorAdvice({ code: 'x' }, 3).action).toBe('login');
    expect(errorAdvice({ code: 'build_failed' }, 1).action).toBe('fix-game');
  });
});

describe('reading the CLI output', () => {
  it('reads a result', () => {
    const p = parseCliJson(JSON.stringify({ type: 'result', command: 'check', data: { ok: true, files: 44, bytes: 99, findings: [finding()] } }));
    expect(p.kind).toBe('result'); if (p.kind === 'result') { expect(p.ok).toBe(true); expect(p.findings).toHaveLength(1); expect(p.files).toBe(44); }
  });
  it('reads an error with its finding', () => {
    const p = parseCliJson(JSON.stringify({ type: 'error', code: 'build_failed', message: 'm', retry: 'after-fix', finding: finding({ certainty: 'certain' }) }));
    expect(p.kind).toBe('error'); if (p.kind === 'error') { expect(p.code).toBe('build_failed'); expect(p.findings).toHaveLength(1); }
  });
  it('never throws on garbage', () => {
    for (const bad of ['', 'not json', 'null', '[]', '{"type":"result"}', '5']) expect(['unreadable', 'result']).toContain(parseCliJson(bad).kind);
  });
});

describe('known findings', () => {
  it('a build hash and a line number in a built file do not change the key', () => {
    const a = finding({ check: 'ice-server', evidence: { observed: 'assets/index-72jUsMlH.js line 2 names the relay r.present.stun.', file: 'assets/index-72jUsMlH.js:2' } });
    const b = finding({ check: 'ice-server', evidence: { observed: 'assets/index-AbCd1234.js line 7 names the relay r.present.stun.', file: 'assets/index-AbCd1234.js:7' } });
    expect(findingKey(a)).toBe(findingKey(b));
    expect(stripHash('assets/index-72jUsMlH.js')).toBe('assets/index-HASH.js');
  });
  it('a source line change makes a finding new again', () => {
    expect(findingKey(finding())).not.toBe(findingKey(finding({ evidence: { observed: 'about.html line 40 reaches threejs.org.', file: 'about.html:40' } })));
  });
  it('splits accepted and new', () => {
    const f1 = finding(); const f2 = finding({ check: 'case-mismatch', evidence: { observed: 'x', file: 'a.js:1' } });
    const r = splitKnown([f1, f2], [{ key: findingKey(f1), note: 'credit link', row: 'Run 1 #1' }]);
    expect(r.accepted).toHaveLength(1); expect(r.accepted[0].note).toBe('credit link'); expect(r.fresh).toEqual([f2]);
  });
});

describe('size and file-count report', () => {
  const entries = [{ path: 'index.html', bytes: 24_000 }, { path: 'assets/a.js', bytes: 700_000 }, { path: 'assets/c.glb', bytes: 3_800_000 }, { path: 'assets/d.glb', bytes: 900_000 }];
  it('counts files and bytes and lists the largest first', () => {
    const r = sizeReport(entries);
    expect(r.files).toBe(4); expect(r.bytes).toBe(5_424_000); expect(r.largest[0].path).toBe('assets/c.glb'); expect(r.byExt['.glb'].files).toBe(2); expect(r.hardOk).toBe(true);
  });
  it('flags limits that are passed', () => {
    const many = Array.from({ length: LIMITS.fileCountMax + 1 }, (_, i) => ({ path: `f${i}.txt`, bytes: 1 }));
    expect(sizeReport(many).hardOk).toBe(false);
    expect(sizeReport([{ path: 'x'.repeat(800), bytes: 1 }]).hardOk).toBe(false);
  });
  it('a soft budget over does not make the report fail, and is shown as known', () => {
    const r = sizeReport(entries, { initialBytes: 5e6, initialJsGzip: 426_000 });
    expect(r.hardOk).toBe(true);
    const md = renderReport(r, { when: 'now', commit: 'abc', cli: '0.13.17', ready: true, steps: [{ name: 'check', ok: true, detail: 'exit 0' }] });
    expect(md).toContain('READY for the owner'); expect(md).toContain('over (known)'); expect(md).toContain('assets/c.glb');
  });
});

describe('file-name lint (case-mismatch)', () => {
  it('accepts lowercase kebab, snake and dotted names', () => {
    expect(lintFileNames(['src/assets/chagy.glb', 'src/assets/world/tower_walker_lod0.glb', 'public/icon-192.png'])).toEqual([]);
  });
  it('refuses capitals, spaces and odd characters', () => {
    const r = lintFileNames(['src/assets/Chagy.glb', 'public/my icon.png', 'public/a+b.png', 'public/ok.png']);
    expect(r.map((i) => i.path)).toEqual(['src/assets/Chagy.glb', 'public/my icon.png', 'public/a+b.png']);
  });
  it('refuses two names that differ only by case', () => {
    expect(lintFileNames(['a/x.png', 'a/X.png']).some((i) => i.rule === 'duplicate' || i.rule === 'name')).toBe(true);
  });
});

describe('references: case-mismatch and missing-import', () => {
  const existing = new Set(['src/main.ts', 'src/game/Game.ts', 'src/assets/chagy.glb', 'index.html']);
  it('resolves relative paths', () => {
    expect(resolveRef('src/game/Game.ts', '../assets/chagy.glb')).toBe('src/assets/chagy.glb');
    expect(resolveRef('src/main.ts', './game/Game')).toBe('src/game/Game');
    expect(resolveRef('index.html', '/src/main.ts')).toBe('src/main.ts');
    expect(resolveRef('a.ts', 'https://x.y/z')).toBeNull();
  });
  it('accepts exact matches, with or without an extension', () => {
    expect(checkReferences([{ from: 'src/main.ts', ref: './game/Game' }, { from: 'src/game/Game.ts', ref: '../assets/chagy.glb' }], existing, ['.ts'])).toEqual([]);
  });
  it('catches capitals that differ from the file on disk', () => {
    const r = checkReferences([{ from: 'src/main.ts', ref: './game/game' }, { from: 'src/game/Game.ts', ref: '../assets/Chagy.glb' }], existing, ['.ts']);
    expect(r.map((x) => x.kind)).toEqual(['case-mismatch', 'case-mismatch']);
  });
  it('catches a file that is not there', () => {
    expect(checkReferences([{ from: 'src/main.ts', ref: './nope' }], existing, ['.ts'])[0].kind).toBe('missing');
  });
  it('finds references in source and in markup', () => {
    expect(sourceReferences("import a from './a'; import('../b.js'); new URL('./c.glb', import.meta.url); import x from 'three'")).toEqual(['./a', '../b.js', './c.glb']);
    expect(markupReferences('<link href="/x.css"><img src="a.png"><div style="background:url(\'b.png\')"></div><a href="#top"><img src="data:image/png;base64,AA">')).toEqual(['/x.css', 'a.png', 'b.png']);
  });
});

describe('bare imports in a build', () => {
  it('finds a specifier a browser cannot resolve', () => {
    expect(findBareImports('import{a}from"three";import("@scope/pkg/sub");import"./ok.js";import x from"/abs.js";import("https://cdn/x.js")')).toEqual(['three', '@scope/pkg/sub']);
  });
  it('does not mistake a method called from for an import', () => {
    expect(findBareImports('const c=Color.from("srgb-linear");x.import("three");obj.from("abc")')).toEqual([]);
    expect(findBareImports('console.warn(`colors from "srgb-linear" to "${q}" now`)')).toEqual([]);
  });
  it('ignores relative, absolute, URL and file-like specifiers', () => {
    expect(findBareImports('import("./a.js");import b from"../b.js";import"data:text/javascript,1";import("node:fs")')).toEqual([]);
  });
});

describe('static build', () => {
  const files = new Set(['index.html', 'assets/a.js']);
  it('accepts a built page', () => {
    expect(staticBuildProblems('<script type="module" src="./assets/a.js"></script>', files)).toEqual([]);
  });
  it('refuses a missing index, a source entry and a dev server', () => {
    expect(staticBuildProblems(null, new Set())[0].kind).toBe('no-index');
    expect(staticBuildProblems('<script type="module" src="/src/main.ts"></script>', files).length).toBeGreaterThan(0);
    expect(staticBuildProblems('<script src="http://localhost:5173/@vite/client"></script>', files).some((p) => p.kind === 'dev-server')).toBe(true);
  });
});

describe('ice-server look-alikes', () => {
  it('real WebRTC use is real', () => {
    expect(findIceTerms('new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com"}]})').real).toEqual(['RTCPeerConnection', 'iceServers', '"stun:']);
  });
  it('a property called stun is only a look-alike', () => {
    const r = findIceTerms('const t=r.present.stun*2');
    expect(r.real).toEqual([]); expect(r.lookalike).toEqual(['r.present.stun']);
  });
});
