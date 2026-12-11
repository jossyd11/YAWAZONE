// Pure helpers for the release pipeline (SPEC 9): reading `opengame check --json`, the repair loop's decision for each
// finding, a list of findings already read and accepted, retry advice for errors, and the size and file-count report.
// No file or network access here, so it is tested (tests/release.test.ts).

/** What the OpenGame CLI's exit codes mean (from `opengame --help`, 0.13.17). */
export const EXIT_CODES = {
  0: 'Done.',
  1: 'A check refused the game: fix the game.',
  2: 'Fix the command or opengame.json.',
  3: 'Sign in, or use another token.',
  4: 'An allowance is used: wait, then run the same command.',
  5: 'OpenGame or the network, and the game is fine: follow the retry guidance, do not edit the game.',
  6: 'Run opengame upgrade.',
  7: 'OpenGame is not open to creators yet.',
  75: 'A page media file is still being checked: run the same command again shortly.',
};

/** The CLI's own limits (`opengame --help`, `limits`) and the project's soft budgets. */
export const LIMITS = {
  fileCountMax: 25_000,
  uncompressedBytesMax: 5_368_709_120,
  fileBytesMax: 1_073_741_824,
  pathBytesMax: 768,
  /** The platform's initial-download warning (docs/PERF_BASELINE.md). */
  initialDownloadWarnBytes: 50 * 1024 * 1024,
  /** `.kiro/steering/tech.md`: initial JavaScript under 250 kB gzip. Known to be exceeded, see docs/PERF_BASELINE.md. */
  initialJsGzipBudget: 250_000,
};

/** Reads the CLI's `--json` output. Returns `{ kind: 'result' | 'error' | 'unreadable', ... }`; never throws. */
export function parseCliJson(text) {
  let o;
  try { o = JSON.parse(text); } catch { return { kind: 'unreadable', findings: [], message: 'The CLI printed something that is not JSON.' }; }
  if (!o || typeof o !== 'object') return { kind: 'unreadable', findings: [], message: 'The CLI printed no object.' };
  if (o.type === 'error') {
    const findings = Array.isArray(o.findings) ? o.findings : o.finding ? [o.finding] : [];
    return { kind: 'error', code: String(o.code ?? ''), message: String(o.message ?? ''), next: o.next ?? null, retry: o.retry ?? null, retryAfterSeconds: o.retryAfterSeconds ?? null, findings };
  }
  const d = o.data ?? {};
  return { kind: 'result', ok: d.ok === true, files: Number(d.files ?? 0), bytes: Number(d.bytes ?? 0), findings: Array.isArray(d.findings) ? d.findings : [], raw: d };
}

/**
 * The repair loop for one finding (SPEC 9):
 *   fault game: certain means change the game with the smallest `fix` and run `verify`; heuristic means read the evidence first.
 *   fault platform: do NOT edit working code, follow `retry`.
 *   fault unknown: wait, do not change code.
 */
export function classifyFinding(f) {
  const retry = `retry: ${f.retry}${f.retryAfterSeconds ? ` after ${f.retryAfterSeconds}s` : ''}`;
  if (f.fault === 'platform') return { action: 'platform-retry', editAllowed: false, text: `Platform fault. Do not edit working code. Follow the guidance (${retry}).` };
  if (f.fault === 'unknown') return { action: 'wait', editAllowed: false, text: `Fault unknown. Wait and run again; do not change code (${retry}).` };
  if (f.certainty === 'certain') return { action: 'fix-game', editAllowed: true, text: `Game fault, certain. Apply the smallest fix, then run: ${f.verify}.` };
  return { action: 'read-evidence', editAllowed: true, text: 'Game fault, heuristic. Read the evidence first; change code only if it is real, and log the decision.' };
}

/** Advice for an error from a deploy or check, by code and exit code. */
export function errorAdvice(err, exitCode) {
  const next = err.next ? ` Next: ${err.next}` : '';
  if (['upload_restarted', 'deploy_day_limited', 'upload_expired'].includes(err.code)) {
    return { action: 'follow-next', text: `Follow the error's next command, or retry with a fresh key: opengame deploy . --json --idempotency-key "retry-$(date +%s)".${next}` };
  }
  if (exitCode === 5 || err.retry === 'later') return { action: 'platform-retry', text: `Platform side. Do not edit the game. ${err.retryAfterSeconds ? `Wait ${err.retryAfterSeconds}s, then ` : ''}run the same command again.${next}` };
  if (exitCode === 4) return { action: 'wait', text: `An allowance is used. ${err.retryAfterSeconds ? `Wait ${err.retryAfterSeconds}s, then ` : ''}run the same command.${next}` };
  if (exitCode === 3) return { action: 'login', text: `Sign in again (device login, only when the owner is ready).${next}` };
  if (exitCode === 6) return { action: 'upgrade', text: 'Run opengame upgrade.' };
  return { action: 'fix-game', text: `The game needs a change. Read the error's finding and message, fix it, run the finding's verify command.${next}` };
}

/** A file name with the build hash taken out (`index-72jUsMlH.js` becomes `index-HASH.js`). */
export function stripHash(s) {
  return String(s).replace(/-[A-Za-z0-9_]{8}(?=\.[a-z0-9]+)/g, '-HASH');
}

/** A stable key for a finding: the check, the file (hash and line numbers of built files removed) and the line for source files. */
export function findingKey(f) {
  const file = String(f.evidence?.file ?? '');
  const [name, line] = file.split(':');
  const built = /(^|\/)assets\//.test(name);
  return `${f.check}|${stripHash(name)}|${built ? '' : (line ?? '')}|${stripHash(String(f.evidence?.observed ?? '')).replace(/\bline \d+\b/g, 'line N')}`;
}

/** Splits findings into ones already read and accepted (`known`, from scripts/known-findings.json) and new ones. */
export function splitKnown(findings, known) {
  const keys = new Map((known ?? []).map((k) => [k.key, k]));
  const accepted = [];
  const fresh = [];
  for (const f of findings) {
    const k = keys.get(findingKey(f));
    if (k) accepted.push({ finding: f, note: k.note, row: k.row }); else fresh.push(f);
  }
  return { accepted, fresh };
}

/** Size and file-count report from `[{ path, bytes }]`, with the limits that matter. */
export function sizeReport(entries, extra = {}) {
  const files = entries.length;
  const bytes = entries.reduce((a, e) => a + e.bytes, 0);
  const byExt = {};
  for (const e of entries) { const m = /\.[A-Za-z0-9]+$/.exec(e.path); const ext = m ? m[0].toLowerCase() : '(none)'; byExt[ext] = byExt[ext] ?? { files: 0, bytes: 0 }; byExt[ext].files++; byExt[ext].bytes += e.bytes; }
  const largest = [...entries].sort((a, b) => b.bytes - a.bytes).slice(0, 8);
  const longestPath = entries.reduce((a, e) => Math.max(a, Buffer.byteLength(e.path)), 0);
  const biggest = largest[0]?.bytes ?? 0;
  const rows = [
    { name: 'Files', value: files, limit: LIMITS.fileCountMax, ok: files <= LIMITS.fileCountMax },
    { name: 'Total bytes', value: bytes, limit: LIMITS.uncompressedBytesMax, ok: bytes <= LIMITS.uncompressedBytesMax },
    { name: 'Largest file', value: biggest, limit: LIMITS.fileBytesMax, ok: biggest <= LIMITS.fileBytesMax },
    { name: 'Longest path (bytes)', value: longestPath, limit: LIMITS.pathBytesMax, ok: longestPath <= LIMITS.pathBytesMax },
  ];
  if (extra.initialBytes !== undefined) rows.push({ name: 'Bytes to reach the title (warn)', value: extra.initialBytes, limit: LIMITS.initialDownloadWarnBytes, ok: extra.initialBytes <= LIMITS.initialDownloadWarnBytes });
  if (extra.initialJsGzip !== undefined) rows.push({ name: 'Initial JavaScript, gzip (project budget)', value: extra.initialJsGzip, limit: LIMITS.initialJsGzipBudget, ok: extra.initialJsGzip <= LIMITS.initialJsGzipBudget, soft: true });
  const hardOk = rows.filter((r) => !r.soft).every((r) => r.ok);
  return { files, bytes, byExt, largest, rows, hardOk };
}

const n = (v) => Number(v).toLocaleString('en-US');

/** The report as markdown (written to docs/DEPLOY_REPORT.md, and printed). */
export function renderReport(r, ctx) {
  const L = [];
  L.push('# Deploy report', '');
  L.push(`Written by \`scripts/predeploy.mjs\` on ${ctx.when}. Commit ${ctx.commit}. CLI ${ctx.cli}.`, '');
  L.push(`Result: **${ctx.ready ? 'READY for the owner to approve a deploy' : 'NOT READY'}**.`, '');
  L.push('## Steps', '', '| Step | Result | Detail |', '|---|---|---|');
  for (const s of ctx.steps) L.push(`| ${s.name} | ${s.ok ? 'pass' : 'FAIL'} | ${String(s.detail).replace(/\|/g, '/')} |`);
  L.push('', '## Size and file count', '', '| Item | Value | Limit | |', '|---|---|---|---|');
  for (const row of r.rows) L.push(`| ${row.name} | ${n(row.value)} | ${n(row.limit)} | ${row.ok ? 'ok' : row.soft ? 'over (known)' : 'OVER'} |`);
  L.push('', '### By type', '', '| Type | Files | Bytes |', '|---|---|---|');
  for (const [ext, v] of Object.entries(r.byExt).sort((a, b) => b[1].bytes - a[1].bytes)) L.push(`| ${ext} | ${n(v.files)} | ${n(v.bytes)} |`);
  L.push('', '### Largest files', '', '| File | Bytes |', '|---|---|');
  for (const e of r.largest) L.push(`| ${e.path} | ${n(e.bytes)} |`);
  if (ctx.findings?.length) {
    L.push('', '## Findings from `opengame check`', '', '| Check | Where | Decision |', '|---|---|---|');
    for (const f of ctx.findings) L.push(`| ${f.check} | ${f.where} | ${f.decision} |`);
  }
  L.push('');
  return L.join('\n');
}
