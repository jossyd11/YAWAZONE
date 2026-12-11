#!/usr/bin/env node
// `opengame check` with the repair loop applied (SPEC 9).
//   node scripts/og-check.mjs [--build] [--log]
// Runs `opengame check . [--build] --json`, then for every finding prints its fault and certainty, what the repair loop says to do,
// and whether it is one already read and accepted (scripts/known-findings.json, each tied to a row in docs/OG_FINDINGS.md).
// A finding that is not on that list is NEW: read it, decide, log it, and add it to the list or fix the game.
// --log appends this run to docs/OG_FINDINGS.md.
// Exit: 0 only when the check passed and every finding is already accepted; 1 for a new finding or a failed check; 5 for a platform error; 2 when the CLI is missing.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendFileSync, readFileSync, existsSync } from 'node:fs';
import { runOpenGame } from './lib/fsutil.mjs';
import { parseCliJson, classifyFinding, errorAdvice, splitKnown, EXIT_CODES } from './lib/release.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const build = argv.includes('--build');
const log = argv.includes('--log');
const quiet = argv.includes('--quiet');
const say = (s = '') => { if (!quiet) console.log(s); };

const r = runOpenGame(['check', '.', ...(build ? ['--build'] : []), '--json'], root);
if (!r.found) { console.error(r.stderr); process.exit(2); }
const parsed = parseCliJson(r.stdout);
const known = existsSync(resolve(root, 'scripts/known-findings.json')) ? JSON.parse(readFileSync(resolve(root, 'scripts/known-findings.json'), 'utf8')) : [];
const out = { exit: r.status, kind: parsed.kind, lines: [], fresh: 0, accepted: 0 };

if (parsed.kind === 'unreadable') { console.error(`og-check: ${parsed.message}\n${r.stdout.slice(0, 500)}${r.stderr.slice(0, 500)}`); process.exit(1); }

const { accepted, fresh } = splitKnown(parsed.findings, known);
out.fresh = fresh.length; out.accepted = accepted.length;
const rows = [];
for (const a of accepted) { const c = classifyFinding(a.finding); rows.push({ f: a.finding, c, state: 'accepted', note: `${a.note} (${a.row})` }); }
for (const f of fresh) { const c = classifyFinding(f); rows.push({ f, c, state: 'NEW', note: 'Not on the accepted list: read the evidence, decide, log it.' }); }

say(`opengame check${build ? ' --build' : ''}: exit ${r.status} (${EXIT_CODES[r.status] ?? 'unknown'})`);
if (parsed.kind === 'result') say(`  ok: ${parsed.ok}, ${parsed.files} files, ${parsed.bytes.toLocaleString('en-US')} bytes`);
if (parsed.kind === 'error') { const adv = errorAdvice(parsed, r.status); say(`  ERROR ${parsed.code}: ${parsed.message}`); say(`  ${adv.text}`); out.advice = adv; }
for (const x of rows) {
  say(`  [${x.state}] ${x.f.check} (${x.f.fault}, ${x.f.certainty}, ${x.f.state}) ${x.f.evidence.file ?? ''}`);
  say(`      ${x.f.evidence.observed}`);
  say(`      ${x.c.text}`);
  say(`      ${x.note}`);
}
if (!rows.length) say('  no findings');

if (log) {
  const when = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const lines = [`\n### Check run ${when} UTC (scripts/og-check.mjs${build ? ' --build' : ''}), exit ${r.status}`, ''];
  if (parsed.kind === 'error') lines.push(`Error \`${parsed.code}\`: ${parsed.message.replace(/\n/g, ' ')} ${out.advice?.text ?? ''}`, '');
  if (rows.length) {
    lines.push('| Check | Fault | Certainty | Where | Decision |', '|---|---|---|---|---|');
    for (const x of rows) lines.push(`| ${x.f.check} | ${x.f.fault} | ${x.f.certainty} | ${x.f.evidence.file ?? ''} | ${x.state === 'accepted' ? `accepted: ${x.note}` : `NEW. ${x.c.text}`} |`);
  } else lines.push('No findings.');
  appendFileSync(resolve(root, 'docs/OG_FINDINGS.md'), lines.join('\n') + '\n');
  say('  logged to docs/OG_FINDINGS.md');
}

const platform = parsed.kind === 'error' && (r.status === 5 || parsed.findings.some((f) => f.fault === 'platform'));
if (platform) process.exit(5);
if (parsed.kind === 'error' || r.status !== 0 || (parsed.kind === 'result' && !parsed.ok) || fresh.length) process.exit(1);
process.exit(0);
