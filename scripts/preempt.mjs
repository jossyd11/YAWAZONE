#!/usr/bin/env node
// Looks at the built site (dist/) for what `opengame check` would refuse: static_build_required, missing-import, bare-import,
// case-mismatch inside the build, and ice-server. Run after `npm run build`.
// Usage: node scripts/preempt.mjs [--dist=dist]        Exit 1 on a problem.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { walk } from './lib/fsutil.mjs';
import { checkReferences, findBareImports, findIceTerms, markupReferences, staticBuildProblems } from './lib/preempt.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (process.argv.find((a) => a.startsWith('--dist=')) ?? '--dist=dist').slice(7);
const dist = resolve(root, arg);
if (!existsSync(dist)) { console.error(`preempt: ${arg}/ does not exist. Run npm run build first (static_build_required).`); process.exit(1); }

const files = walk(dist, dist, new Set());
const existing = new Set(files.map((f) => f.path));
for (const p of [...existing]) { const segs = p.split('/'); for (let i = 1; i < segs.length; i++) existing.add(segs.slice(0, i).join('/')); }
const text = (p) => readFileSync(resolve(dist, p), 'utf8');
const problems = [];
const notes = [];

// static_build_required
const index = existing.has('index.html') ? text('index.html') : null;
for (const p of staticBuildProblems(index, existing)) problems.push(`static_build_required  ${p.text}`);

// case-mismatch and missing-import inside the build: what index.html, the CSS and the JavaScript chunks point at
const refs = [];
for (const f of files) {
  if (/\.(html|css)$/.test(f.path)) for (const r of markupReferences(text(f.path))) refs.push({ from: f.path, ref: r });
  if (/\.m?js$/.test(f.path)) {
    const js = text(f.path);
    for (const m of js.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])(\.{1,2}\/[^"']+)\1/g)) refs.push({ from: f.path, ref: m[2] });
    for (const bare of findBareImports(js)) problems.push(`bare-import  ${f.path} imports "${bare}", which a browser cannot resolve`);
  }
}
const siteRoot = refs.map((r) => (r.ref.startsWith('/') ? { from: 'index.html', ref: r.ref.replace(/^\//, '') } : r));
for (const i of checkReferences(siteRoot, existing, [])) problems.push(`${i.kind === 'missing' ? 'missing-import' : 'case-mismatch'}  ${i.from}: ${i.text}`);

// ice-server: real WebRTC use is a problem to read; a property that merely contains "stun" is a look-alike
for (const f of files.filter((x) => /\.m?js$/.test(x.path))) {
  const { real, lookalike } = findIceTerms(text(f.path));
  if (real.length) problems.push(`ice-server  ${f.path} uses WebRTC relay terms: ${real.join(', ')}. Read it; the description must say so if the game really uses a relay.`);
  if (lookalike.length) notes.push(`ice-server look-alike in ${f.path}: ${lookalike.join(', ')} (a property named stun; the PAKO present's stun time)`);
}

if (problems.length) { console.error(`preempt: ${problems.length} problem(s) in ${arg}/\n  ${problems.join('\n  ')}`); process.exit(1); }
console.log(`preempt: clean (${files.length} files, ${refs.length} references checked in ${arg}/)`);
for (const n of notes) console.log(`  note: ${n}`);
