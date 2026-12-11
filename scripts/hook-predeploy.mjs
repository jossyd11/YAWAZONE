#!/usr/bin/env node
/**
 * Kiro PreToolUse hook helper. Reads the hook's JSON from stdin; if the tool call is an
 * `opengame deploy` or `opengame publish` command, runs the forbidden-term scan first and blocks
 * the call (exit 2, reason on stderr) when it finds anything. Any other call passes through.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let input = '';
for await (const chunk of process.stdin) input += chunk;

if (!/\bopengame\s+(deploy|publish)\b/.test(input)) process.exit(0);

const scan = spawnSync(process.execPath, [resolve(root, 'scripts/forbidden-scan.mjs')], { cwd: root, encoding: 'utf8' });
if (scan.status === 0) process.exit(0);

process.stderr.write(`Deploy blocked: forbidden-scan found terms the jam rules refuse.\n${scan.stdout}${scan.stderr}`);
process.exit(2);
