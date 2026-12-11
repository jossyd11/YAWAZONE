#!/usr/bin/env node
// File-name and reference lint (the `case-mismatch` and `missing-import` findings, caught before OpenGame does).
//   1. asset folders (src/assets, public): names must be lowercase letters, digits, "." "_" "-" (no spaces, no capitals, no case-only duplicates)
//   2. every relative import in src, and every src/href/url() in index.html and the CSS, must exist with exactly that case
// Usage: node scripts/lint-filenames.mjs        Exit 1 when it finds a problem.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walk, read } from './lib/fsutil.mjs';
import { lintFileNames, checkReferences, sourceReferences, markupReferences } from './lib/preempt.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const all = walk(root);
const existing = new Set(all.map((f) => f.path));
// a reference may name a folder (`new URL('../assets', import.meta.url)`)
for (const p of [...existing]) { const segs = p.split('/'); for (let i = 1; i < segs.length; i++) existing.add(segs.slice(0, i).join('/')); }
const problems = [];

const assets = all.filter((f) => /^(src\/assets|public)\//.test(f.path)).map((f) => f.path);
for (const i of lintFileNames(assets)) problems.push(`name       ${i.path}: ${i.text}`);

const refs = [];
for (const f of all) {
  if (/\.(ts|tsx|js|mjs|cjs)$/.test(f.path) && /^src\//.test(f.path)) for (const r of sourceReferences(read(resolve(root, f.path)))) refs.push({ from: f.path, ref: r });
  else if (/\.(html|css)$/.test(f.path) && /^(index\.html|public\/|src\/)/.test(f.path)) for (const r of markupReferences(read(resolve(root, f.path)))) refs.push({ from: f.path, ref: r });
}
// a leading "/" in index.html or public pages means "the site root": public/ is served from there, and index.html sits there
const rooted = refs.map((r) => (r.ref.startsWith('/') ? { from: r.from, ref: r.ref.replace(/^\//, '') } : r)).map((r) => ({ from: r.from.startsWith('public/') || r.from === 'index.html' ? 'index.html' : r.from, ref: r.ref }));
const withPublic = new Set([...existing, ...[...existing].filter((p) => p.startsWith('public/')).map((p) => p.slice('public/'.length))]);
for (const i of checkReferences(rooted, withPublic, ['.ts', '.tsx', '.js', '.mjs', '.json', '.css'])) problems.push(`${i.kind.padEnd(10)} ${i.from}: ${i.text}`);

if (problems.length) { console.error(`lint-filenames: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`); process.exit(1); }
console.log(`lint-filenames: clean (${assets.length} asset names, ${refs.length} references checked)`);
