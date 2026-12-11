#!/usr/bin/env node
/**
 * Kiro PreToolUse hook (SPEC 9). Reads the hook's JSON from stdin. If the tool call is an `opengame deploy` or
 * `opengame publish` command (a `--dry-run` is let through, it uploads nothing), it runs scripts/predeploy.mjs:
 * the forbidden-content scan, the file-name lint, `opengame check . --build`, the build-output checks and the size report.
 *   - any step fails: the call is blocked (exit 2, the reasons on stderr);
 *   - every step passes: the call is NOT allowed to run silently. The hook answers "ask", so the owner has to say yes
 *     to a deploy or a publish (the brief: never deploy or publish without the owner's approval).
 * Any other command passes through untouched.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let input = '';
for await (const chunk of process.stdin) input += chunk;

if (!/\bopengame\s+(deploy|publish|submit)\b/.test(input)) process.exit(0);
if (/--dry-run\b/.test(input)) process.exit(0);

const r = spawnSync(process.execPath, [resolve(root, 'scripts/predeploy.mjs'), '--quiet'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (r.status !== 0) {
  const why = (r.stdout + r.stderr).trim().split('\n').slice(0, 12).join('\n');
  process.stderr.write(`Deploy blocked: the pre-deploy checks did not pass.\n${why}\nSee docs/DEPLOY_REPORT.md. Fix what is marked FAIL, then try again.\n`);
  process.exit(2);
}
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'Every pre-deploy check passed (docs/DEPLOY_REPORT.md). A deploy or a publish needs the owner\'s yes.' } }) + '\n');
process.exit(0);
