#!/usr/bin/env node
/**
 * Forbidden-term scan for the OpenGame Game Jam build rules.
 *
 * Scans every tracked and untracked (not git-ignored) text file, plus file names, for ads,
 * tracking, crypto, payments, secrets and Kiroween branding. Prints `file:line [rule] text`
 * for each hit and exits 1 if there is any hit, 0 if the repo is clean.
 *
 * Usage: node scripts/forbidden-scan.mjs [--json]
 *
 * The only files skipped are this script and the two documents that must quote the terms:
 * the jam brief (`.kiro/steering/opengame-jam.md`) and `docs/DEV_HISTORY.md`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Files that may quote the forbidden terms by design. */
const SKIP = new Set([
  'scripts/forbidden-scan.mjs',
  '.kiro/steering/opengame-jam.md',
  'docs/DEV_HISTORY.md',
]);

/** [rule, regex]. All case-insensitive. */
const RULES = [
  ['ads', /admob|adsense|googletag|doubleclick|googlesyndication|adservice|\bapplovin\b|\bunity-?ads\b|\bironsource\b|\bpoki\b|\bcrazygames\b|\bgamedistribution\b/i],
  ['tracking', /analytics|\bgtag\b|\bfbq\b|connect\.facebook\.net|hotjar|fullstory|logrocket|mouseflow|clarity\.ms|\bmixpanel\b|\bposthog\b|\bsegment\.(com|io)\b/i],
  ['crypto', /solana|wallet|magic[\s_-]?eden|magiceden|metamask|\bnfts?\b|avalanche|\bavax\b|@ton\/|\btonconnect\b|\btonweb\b|\bton-core\b|\bton[\s_-]?(sdk|connect|wallet|blockchain)\b|blockchain|coinhive|cryptonight|web3|\bethers\b/i],
  ['payments', /\bstripe\b|paypal|donat(e|ion)|\bko-?fi\b|buymeacoffee|\bpatreon\b|gumroad|lemon\s?squeezy|paddle\.com|\bpaymentrequest\b|google\s?pay|apple\s?pay/i],
  ['secrets', /api[_-]?key|\bsk-[A-Za-z0-9_-]{16,}/i],
  ['branding', /kiroween/i],
  ['encrypted-pack', /\.pck\b/i],
];

/**
 * Rules a file is exempt from, by rule name. `package-lock.json` carries npm `funding` metadata (for example a
 * patreon link for a dependency's maintainer); it is not shipped in the build. Keep this list short and give a reason.
 */
const EXEMPT = {
  'package-lock.json': new Set(['payments']),
  // OG spec data copied from the OpenGame SDK: "stripe" is a shirt style there, not a payment provider
  'src/render/og/ogSpec.js': new Set(['payments']),
};

const json = process.argv.includes('--json');

function listFiles() {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
  }).toString('utf8');
  return out.split('\0').filter(Boolean);
}

function isBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

const hits = [];

for (const rel of listFiles()) {
  if (SKIP.has(rel)) continue;
  let st;
  try {
    st = statSync(resolve(root, rel));
  } catch {
    continue; // deleted in the working tree but still in the index
  }
  if (!st.isFile()) continue;

  // file names count too
  const exempt = EXEMPT[rel] ?? new Set();
  const rules = RULES.filter(([rule]) => !exempt.has(rule));
  for (const [rule, re] of rules) {
    if (re.test(rel)) hits.push({ file: rel, line: 0, rule, text: '(file name)' });
  }

  const buf = readFileSync(resolve(root, rel));
  if (isBinary(buf)) continue;
  const lines = buf.toString('utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const [rule, re] of rules) {
      if (re.test(line)) hits.push({ file: rel, line: i + 1, rule, text: line.trim().slice(0, 140) });
    }
  }
}

if (json) {
  console.log(JSON.stringify({ ok: hits.length === 0, hits }, null, 2));
} else if (hits.length === 0) {
  console.log('forbidden-scan: clean');
} else {
  for (const h of hits) console.log(`${h.file}:${h.line} [${h.rule}] ${h.text}`);
  console.error(`forbidden-scan: ${hits.length} hit(s)`);
}
process.exit(hits.length === 0 ? 0 : 1);
