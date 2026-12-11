import { afterAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve(__dirname, '..', 'scripts', 'preempt.mjs');
const made: string[] = [];

/** Builds a small fake `dist` folder and runs scripts/preempt.mjs on it. */
function run(files: Record<string, string>): { status: number; out: string } {
  const base = mkdtempSync(join(tmpdir(), 'preempt-'));
  made.push(base);
  const dist = join(base, 'dist');
  for (const [p, text] of Object.entries(files)) { mkdirSync(join(dist, p, '..'), { recursive: true }); writeFileSync(join(dist, p), text); }
  mkdirSync(dist, { recursive: true });
  const r = spawnSync(process.execPath, [script, `--dist=${dist}`], { encoding: 'utf8' });
  return { status: r.status ?? -1, out: r.stdout + r.stderr };
}
afterAll(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

const GOOD_INDEX = '<!doctype html><link rel="stylesheet" href="./assets/app.css"><script type="module" src="./assets/app.js"></script>';

describe('scripts/preempt.mjs on a built folder (SPEC 9 pre-empts)', () => {
  it('passes a clean static build', () => {
    const r = run({ 'index.html': GOOD_INDEX, 'assets/app.js': 'console.log(1)', 'assets/app.css': 'body{}' });
    expect(r.status).toBe(0);
  });
  it('static_build_required: no index.html', () => {
    const r = run({ 'assets/app.js': 'x' });
    expect(r.status).toBe(1); expect(r.out).toContain('static_build_required');
  });
  it('static_build_required: the page still loads the source entry', () => {
    const r = run({ 'index.html': '<script type="module" src="/src/main.ts"></script>', 'src/main.ts': 'x' });
    expect(r.status).toBe(1); expect(r.out).toContain('static_build_required');
  });
  it('missing-import: a file the page names is not there', () => {
    const r = run({ 'index.html': GOOD_INDEX, 'assets/app.js': 'x' });
    expect(r.status).toBe(1); expect(r.out).toContain('missing-import'); expect(r.out).toContain('app.css');
  });
  it('missing-import: a chunk the bundle imports is not there', () => {
    const r = run({ 'index.html': GOOD_INDEX, 'assets/app.js': 'import("./chunk.js")', 'assets/app.css': 'b{}' });
    expect(r.status).toBe(1); expect(r.out).toContain('missing-import'); expect(r.out).toContain('chunk.js');
  });
  it('case-mismatch: the page names a file with other capitals', () => {
    const r = run({ 'index.html': '<script type="module" src="./assets/App.js"></script>', 'assets/app.js': 'x' });
    expect(r.status).toBe(1); expect(r.out).toContain('case-mismatch');
  });
  it('bare-import: the bundle still imports a package by name', () => {
    const r = run({ 'index.html': GOOD_INDEX, 'assets/app.js': 'import{a}from"three";a()', 'assets/app.css': 'b{}' });
    expect(r.status).toBe(1); expect(r.out).toContain('bare-import'); expect(r.out).toContain('three');
  });
  it('ice-server: real WebRTC relay use is reported', () => {
    const r = run({ 'index.html': GOOD_INDEX, 'assets/app.js': 'new RTCPeerConnection({iceServers:[{urls:"stun:s.example.org"}]})', 'assets/app.css': 'b{}' });
    expect(r.status).toBe(1); expect(r.out).toContain('ice-server');
  });
  it('ice-server: a property that is only called stun passes with a note', () => {
    const r = run({ 'index.html': GOOD_INDEX, 'assets/app.js': 'const t=r.present.stun', 'assets/app.css': 'b{}' });
    expect(r.status).toBe(0); expect(r.out).toContain('look-alike');
  });
  it('a missing output folder says to build first', () => {
    const r = spawnSync(process.execPath, [script, '--dist=/nonexistent/dist'], { encoding: 'utf8' });
    expect(r.status).toBe(1); expect(r.stdout + r.stderr).toContain('static_build_required');
  });
});
