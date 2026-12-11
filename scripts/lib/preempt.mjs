// Checks that catch, before `opengame check` does, the problems the brief names: case-mismatch, static_build_required,
// missing-import, bare-import and ice-server. Pure: they take file names and file text and return problems.

/** Names OpenGame's Linux hosts treat as different files from ours: lowercase letters, digits, `.`, `_`, `-` only, per segment. */
const NAME_RE = /^[a-z0-9][a-z0-9._-]*$/;

/**
 * File-name lint for asset folders. A name with a capital, a space or an odd character works on a Mac or Windows
 * checkout and breaks on the host (the `case-mismatch` finding); two names that differ only by case cannot both exist there.
 * @param {string[]} paths relative paths such as `src/assets/world/tower.glb`
 */
export function lintFileNames(paths) {
  const issues = [];
  const seen = new Map();
  for (const p of paths) {
    const segs = p.split('/');
    for (const seg of segs) {
      if (!NAME_RE.test(seg)) { issues.push({ path: p, rule: 'name', text: `"${seg}" must use lowercase letters, digits, "." "_" "-" only` }); break; }
    }
    if (Buffer.byteLength(p) > 768) issues.push({ path: p, rule: 'length', text: 'path is longer than 768 bytes' });
    const low = p.toLowerCase();
    if (seen.has(low) && seen.get(low) !== p) issues.push({ path: p, rule: 'duplicate', text: `differs only by case from ${seen.get(low)}` });
    else seen.set(low, p);
  }
  return issues;
}

/** Resolves `ref` (as written in `from`) against `fromFile`'s folder. Both are slash paths without a leading slash. */
export function resolveRef(fromFile, ref) {
  if (/^[a-z]+:/i.test(ref) || ref.startsWith('//')) return null; // a URL
  const clean = ref.split('#')[0].split('?')[0];
  if (!clean) return null;
  const base = clean.startsWith('/') ? [] : fromFile.split('/').slice(0, -1);
  for (const seg of clean.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') base.pop(); else base.push(seg);
  }
  return base.join('/');
}

/**
 * References whose target is not on disk exactly as written.
 * `case-mismatch`: a file exists with other capitals. `missing`: no file of that name at all.
 * @param {{ from: string; ref: string }[]} refs
 * @param {Set<string>} existing exact paths on disk
 * @param {string[]} [tryExt] extensions to try when the reference has none (TypeScript imports)
 */
export function checkReferences(refs, existing, tryExt = []) {
  const lower = new Map();
  for (const p of existing) lower.set(p.toLowerCase(), p);
  const out = [];
  for (const { from, ref } of refs) {
    const target = resolveRef(from, ref);
    if (target === null) continue;
    const candidates = [target, ...tryExt.map((e) => target + e), ...tryExt.map((e) => `${target}/index${e}`)];
    if (candidates.some((c) => existing.has(c))) continue;
    const alt = candidates.map((c) => lower.get(c.toLowerCase())).find(Boolean);
    out.push(alt ? { kind: 'case-mismatch', from, ref, text: `"${ref}" is written with other capitals than the file "${alt}"` } : { kind: 'missing', from, ref, text: `"${ref}" does not exist` });
  }
  return out;
}

/** The relative references in TypeScript or JavaScript source: static and dynamic imports, `new URL('./x', import.meta.url)`. */
export function sourceReferences(code) {
  const refs = [];
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bnew URL\(\s*)(['"])(\.{1,2}\/[^'"]+|\/[^'"]+)\1/g;
  let m;
  while ((m = re.exec(code))) refs.push(m[2]);
  return refs;
}

/** `src` and `href` values, and CSS `url(...)`, in HTML or CSS text. */
export function markupReferences(text) {
  const refs = [];
  const re = /(?:\b(?:src|href|poster)\s*=\s*(["'])([^"']+)\1|url\(\s*(["']?)([^)"']+)\3\s*\))/gi;
  let m;
  while ((m = re.exec(text))) refs.push((m[2] ?? m[4]).trim());
  return refs.filter((r) => r && !r.startsWith('data:') && !r.startsWith('blob:') && !r.startsWith('#') && !r.startsWith('mailto:'));
}

/**
 * Module specifiers in a built bundle that a browser cannot resolve: a bare name such as `three` or `@scope/pkg`.
 * (A bundler is supposed to have replaced every one of them.) Looks at `from"x"`, `import"x"` and `import("x")` in minified output.
 */
export function findBareImports(js) {
  const found = new Set();
  // `from` and `import` as keywords, not as a method name (three.js has `Color.from("srgb-linear")`)
  // the build is minified: `from"x"`, `import"x"` and `import("x")` have no space, which also skips sentences such as `from "srgb-linear" to`
  const re = /(?<![.\w$])(?:from|import)\(?(["'])([^"']{1,120})\1/g;
  let m;
  while ((m = re.exec(js))) {
    const spec = m[2];
    if (/^(\.{1,2}\/|\/|https?:|data:|blob:|node:)/.test(spec)) continue;
    if (/^@?[a-z][a-z0-9._-]*(\/[a-z0-9._-]+)*$/i.test(spec) && !/\s/.test(spec) && !/\.(js|mjs|css|json|glb|png|svg|woff2?)$/i.test(spec)) found.add(spec);
  }
  return [...found];
}

/**
 * `static_build_required`: the output must be a finished static site. index.html at the root, scripts and styles it names
 * present, no pointer to source files or a dev server.
 * @param {string | null} indexHtml
 * @param {Set<string>} existing paths inside the output folder
 */
export function staticBuildProblems(indexHtml, existing) {
  const out = [];
  if (indexHtml === null || !existing.has('index.html')) return [{ kind: 'no-index', text: 'the output folder has no index.html at its root' }];
  for (const ref of markupReferences(indexHtml)) {
    if (/^(https?:)?\/\//.test(ref)) continue;
    if (/(^|\/)src\/|\.tsx?($|\?)|\/@vite|\/@id\/|\/node_modules\//.test(ref)) out.push({ kind: 'source-reference', text: `index.html points at source or dev-server code: ${ref}` });
  }
  if (/localhost|127\.0\.0\.1|:5173|:3000/.test(indexHtml)) out.push({ kind: 'dev-server', text: 'index.html mentions a local server address' });
  if (/<script[^>]+type=["']module["'][^>]+src=["']\/src\//.test(indexHtml)) out.push({ kind: 'dev-entry', text: 'index.html still loads /src/ as its entry (the dev page, not the build)' });
  return out;
}

/**
 * The words the `ice-server` check looks for. Real WebRTC use (an `RTCPeerConnection`, an `iceServers` list, a `stun:` or `turn:`
 * address) is `real`. A bare property called `stun` (the PAKO present's stun time in this game) is a `lookalike`.
 */
export function findIceTerms(js) {
  const real = [];
  const lookalike = [];
  for (const m of js.matchAll(/RTCPeerConnection|iceServers|["'`]stuns?:|["'`]turns?:/g)) real.push(m[0]);
  for (const m of js.matchAll(/[\w$]+\.[\w$]*\.?stun\b/g)) lookalike.push(m[0]);
  return { real: [...new Set(real)], lookalike: [...new Set(lookalike)] };
}
