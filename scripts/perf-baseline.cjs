// Baseline measurements for docs/PERF_BASELINE.md. Serves dist/ (run `npm run build` first),
// loads the title in headless Chromium and reports:
//   - time to first contentful paint and to an enabled start button
//   - bytes transferred to reach the title, per resource type, and the biggest files
//   - any request that left 127.0.0.1 (must be none: the first frame has to draw offline)
//   - draw calls and triangles per quality tier (exact), and JS heap
//   - frame-time stats in the title scene and in a run (NOT representative when GL is software)
// Usage: node scripts/perf-baseline.cjs [--size=1280x720]
// Needs `playwright` resolvable (NODE_PATH) and PLAYWRIGHT_BROWSERS_PATH if browsers are not installed globally.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const sizeArg = (process.argv.find((a) => a.startsWith('--size=')) || '--size=1280x720').slice(7).split('x').map(Number);

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

function stats(frames) {
  const s = [...frames].sort((a, b) => a - b);
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  const p99 = s[Math.min(s.length - 1, Math.floor(s.length * 0.99))];
  return { frames: frames.length, avgFps: +(1000 / avg).toFixed(1), onePercentLowFps: +(1000 / p99).toFixed(1), worstFrameMs: +s[s.length - 1].toFixed(1) };
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: sizeArg[0], height: sizeArg[1] }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const external = [];
  const sizes = [];
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });
  page.on('response', async (r) => {
    if (!r.url().startsWith(origin)) return; // blob: and data: URLs re-read bytes already counted
    try { const b = await r.body(); sizes.push({ url: r.url().replace(origin, ''), bytes: b.length }); } catch { /* ignore */ }
  });
  const gl = await page.evaluate(() => 'ok').then(async () => {
    const p2 = await ctx.newPage();
    const info = await p2.evaluate(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2'); if (!g) return 'none'; const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
    await p2.close();
    return info;
  });

  const t0 = Date.now();
  await page.goto(`${origin}/index.html?debug`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 120000 });
  const toStartMs = Date.now() - t0;
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return { domContentLoadedMs: Math.round(n.domContentLoadedEventEnd), fcpMs: fcp ? Math.round(fcp.startTime) : null };
  });
  const byType = {};
  for (const s of sizes) { const ext = (s.url.split('?')[0].match(/\.[a-z0-9]+$/i) || ['(page)'])[0]; byType[ext] = (byType[ext] || 0) + s.bytes; }
  const total = sizes.reduce((a, b) => a + b.bytes, 0);
  const biggest = [...sizes].sort((a, b) => b.bytes - a.bytes).slice(0, 6);

  // title attract scene frames
  const title = await page.evaluate(async () => {
    const frames = []; let last = performance.now(); const t = last;
    while (performance.now() - t < 3000) { await new Promise((r) => requestAnimationFrame(r)); const n = performance.now(); frames.push(n - last); last = n; }
    return frames;
  });
  const heapTitle = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);

  // the ally models arrive after the title (SPEC 8): wait for them so the tier counts are of the finished scene
  await page.waitForFunction(() => { const g = window.__chagy.game; return g.squirrelGltf.source === 'glb' && g.pakoAsset.source === 'glb'; }, null, { timeout: 60000 }).catch(() => {});
  await page.click('#btn-start');
  await page.waitForTimeout(2500);
  const tiers = {};
  for (const tier of ['high', 'medium', 'low']) {
    await page.evaluate((t) => window.__chagy.game.applyQuality(t), tier);
    await page.waitForTimeout(1500);
    tiers[tier] = await page.evaluate(async () => {
      const gr = window.__chagy.game.gr; const info = gr.renderer.info; info.autoReset = false;
      const frames = []; let last = performance.now(); const t = last; let calls = 0, tris = 0;
      while (performance.now() - t < 4000) {
        info.reset(); await new Promise((r) => requestAnimationFrame(r)); const n = performance.now(); frames.push(n - last); last = n;
        calls = Math.max(calls, info.render.calls); tris = Math.max(tris, info.render.triangles);
      }
      info.autoReset = true;
      return { frames, calls, triangles: tris, geometries: info.memory.geometries, textures: info.memory.textures };
    });
  }
  const heapRun = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);

  const out = {
    viewport: `${sizeArg[0]}x${sizeArg[1]}`,
    glRenderer: gl,
    softwareGl: /swiftshader|llvmpipe|software/i.test(String(gl)),
    cpuCores: require('os').cpus().length,
    loadTimings: { toEnabledStartButtonMs: toStartMs, ...nav },
    transferredToTitle: { totalBytes: total, byType, biggest, requests: sizes.length },
    externalRequests: external,
    heapMb: { title: heapTitle, afterRun: heapRun },
    titleFrames: stats(title),
    tiers: Object.fromEntries(Object.entries(tiers).map(([k, v]) => [k, { calls: v.calls, triangles: v.triangles, geometries: v.geometries, textures: v.textures, ...stats(v.frames) }])),
    pageErrors: errors,
  };
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
