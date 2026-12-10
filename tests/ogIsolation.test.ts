import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.(ts|tsx|js|mjs)$/.test(p) ? [p] : [];
  });
}

describe('the og layer is the only place that talks to OpenGame', () => {
  const files = sourceFiles('src');

  it('only src/platform/og.ts imports the SDK package', () => {
    const importers = files.filter((f) => /from\s+['"]@opengamehq\/sdk|import\(\s*['"]@opengamehq\/sdk|require\(\s*['"]@opengamehq\/sdk/.test(readFileSync(f, 'utf8')));
    expect(importers.map((f) => f.replace(/\\/g, '/'))).toEqual(['src/platform/og.ts']);
  });

  it('nothing else touches the page global or the SDK bridge', () => {
    const offenders = files.filter((f) => !f.replace(/\\/g, '/').startsWith('src/platform/') && /window\.OpenGame|\bOpenGame\.og\b|@opengamehq\/sdk\/(bridge|global|og-platform)/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('src/core never imports the platform layer (core stays pure)', () => {
    const offenders = files.filter((f) => f.replace(/\\/g, '/').startsWith('src/core/') && /from\s+['"][./]+\/platform\/og/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
