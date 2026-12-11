#!/usr/bin/env node
// Everything that must be clean before the owner is asked to approve a deploy (SPEC 9):
//   1. forbidden-content scan            (scripts/forbidden-scan.mjs)
//   2. file-name and reference lint      (scripts/lint-filenames.mjs)
//   3. opengame check . --build          (scripts/og-check.mjs --build: new findings block, accepted ones are listed)
//   4. build-output checks               (scripts/preempt.mjs: static build, bare imports, case, ice-server)
//   5. size and file-count report        (written to docs/DEPLOY_REPORT.md)
//   6. optional --rehearse: `opengame deploy . --dry-run` (builds, checks and packages; uploads nothing)
// It never deploys. Usage: node scripts/predeploy.mjs [--rehearse] [--quiet]     Exit 0 only when every step passes.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { walk, runOpenGame } from './lib/fsutil.mjs';
import { parseCliJson, sizeReport, renderReport, splitKnown, classifyFinding } from './lib/release.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const quiet = argv.includes('--quiet');
const say = (s = '') => { if (!quiet) console.log(s); };
const steps = [];
const node = (script, args = []) => spawnSync(process.execPath, [resolve(root, 'scripts', script), ...args], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const first = (r) => (r.stdout + r.stderr).trim().split('\n').slice(0, 6).join(' / ').slice(0, 400);
// the scan's own output quotes the text it objects to; the report and this screen name only the place and the rule
const placesOnly = (r) => (r.stdout + r.stderr).split('\n').map((l) => (/^(\S+:\d+) \[([a-z-]+)\]/.exec(l) ?? []).slice(1).join(' ')).filter(Boolean).slice(0, 8).join('; ') || first(r);
const step = (name, r, okDetail) => { const ok = r.status === 0; steps.push({ name, ok, detail: ok ? okDetail ?? first(r) : first(r) }); say(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : `\n      ${first(r)}`}`); return ok; };

{ const scan = node('forbidden-scan.mjs'); step('Forbidden-content scan', scan.status === 0 ? scan : { status: scan.status, stdout: placesOnly(scan), stderr: '' }); }
step('File-name and reference lint', node('lint-filenames.mjs'));
const check = node('og-check.mjs', ['--build', '--quiet']);
// og-check prints nothing when quiet; run the CLI once more for the report's findings (cheap: the build is already fresh)
const cli = runOpenGame(['check', '.', '--json'], root);
const parsed = parseCliJson(cli.stdout);
const known = existsSync(resolve(root, 'scripts/known-findings.json')) ? JSON.parse(readFileSync(resolve(root, 'scripts/known-findings.json'), 'utf8')) : [];
const { accepted, fresh } = parsed.kind === 'result' ? splitKnown(parsed.findings, known) : { accepted: [], fresh: [] };
step('opengame check . --build', check, `exit 0, ${parsed.kind === 'result' ? `${parsed.files} files, ${accepted.length} accepted finding(s), ${fresh.length} new` : 'see og-check'}`);
const pre = node('preempt.mjs');
step('Build-output checks', pre, first(pre));

// size report from the folder OpenGame packages
const entries = walk(resolve(root, 'dist'), resolve(root, 'dist'), new Set());
const gz = (re) => entries.filter((e) => re.test(e.path)).reduce((a, e) => a + gzipSync(readFileSync(resolve(root, 'dist', e.path))).length, 0);
const report = sizeReport(entries, { initialJsGzip: gz(/^assets\/(index|three)-[^/]+\.js$/) });
steps.push({ name: 'Size and file count', ok: report.hardOk, detail: `${report.files} files, ${report.bytes.toLocaleString('en-US')} bytes` });
say(`${report.hardOk ? 'pass' : 'FAIL'}  Size and file count: ${report.files} files, ${report.bytes.toLocaleString('en-US')} bytes`);
for (const row of report.rows) say(`      ${row.name}: ${row.value.toLocaleString('en-US')} of ${row.limit.toLocaleString('en-US')}${row.ok ? '' : row.soft ? '  (over the project budget, known: docs/PERF_BASELINE.md)' : '  OVER'}`);

if (argv.includes('--rehearse')) {
  const d = runOpenGame(['deploy', '.', '--dry-run', '--json'], root);
  const p = parseCliJson(d.stdout);
  const ok = d.status === 0 && (p.kind === 'result');
  steps.push({ name: 'Rehearsal: opengame deploy . --dry-run', ok, detail: ok ? 'built, checked and packaged; nothing uploaded' : `exit ${d.status}: ${(p.kind === 'error' ? p.message : d.stderr || d.stdout).slice(0, 300)}` });
  say(`${ok ? 'pass' : 'FAIL'}  Rehearsal (dry run): ${steps[steps.length - 1].detail}`);
}

const ready = steps.every((s) => s.ok);
let commit = 'unknown';
try { commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim() || 'unknown'; } catch { /* no git */ }
const cliVersion = (cli.stdout.match(/"version":\s*"([^"]+)"/) ?? [])[1] ?? '0.13.17';
const md = renderReport(report, {
  when: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', commit, cli: cliVersion, ready, steps,
  findings: [...accepted.map((a) => ({ check: a.finding.check, where: a.finding.evidence.file ?? '', decision: `accepted: ${a.note}` })), ...fresh.map((f) => ({ check: f.check, where: f.evidence.file ?? '', decision: `NEW: ${classifyFinding(f).text}` }))],
});
writeFileSync(resolve(root, 'docs/DEPLOY_REPORT.md'), md);
say(`\n${ready ? 'READY: every step passed. A deploy still needs the owner\'s yes. Report: docs/DEPLOY_REPORT.md' : 'NOT READY: fix the steps marked FAIL. Report: docs/DEPLOY_REPORT.md'}`);
process.exit(ready ? 0 : 1);
