// Small file helpers shared by the release scripts.
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

export const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'android', '.kiro', 'coverage', 'source']);

/** Every file under `dir` as a slash path relative to `base`, skipping the folders in `skip`. */
export function walk(dir, base = dir, skip = SKIP_DIRS) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) { if (!skip.has(name)) out.push(...walk(p, base, skip)); }
    else out.push({ path: relative(base, p).split(sep).join('/'), bytes: s.size });
  }
  return out;
}

export const read = (p) => readFileSync(p, 'utf8');

/** Runs the OpenGame CLI. Looks at OPENGAME_BIN, then `opengame` on the PATH. Returns { found, status, stdout, stderr }. */
export function runOpenGame(args, cwd) {
  const bin = process.env.OPENGAME_BIN || 'opengame';
  const r = spawnSync(bin, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', OPENGAME_UPDATE_NOTICE: '0' } });
  if (r.error && r.error.code === 'ENOENT') return { found: false, status: 2, stdout: '', stderr: `The OpenGame CLI was not found ("${bin}"). Install it (npm i -g @opengamehq/cli) or set OPENGAME_BIN.` };
  return { found: true, status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
