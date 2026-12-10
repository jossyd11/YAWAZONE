// Browser checks for SPEC 8 loading: the bar follows real bytes and never goes backwards, and PAKO's model is fetched after the title is playable.
// Usage: npm run build && node scripts/verify-loading.cjs [--kbps=12000]
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', 'dist');
const KBPS = Number((process.argv.find((a) => a.startsWith('--kbps=')) || '--kbps=12000').slice(7));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Content-Length': fs.statSync(f).size }); fs.createReadStream(f).pipe(res); });
const results = []; const check = (n, ok, x = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${x ? ' :: ' + x : ''}`); };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const BASE = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: (KBPS * 1000) / 8, uploadThroughput: (KBPS * 1000) / 8 });
  const t0 = Date.now(); const finished = {}; const bytesBy = {};
  page.on('requestfinished', async (r) => { const u = r.url(); const sz = (await r.sizes().catch(() => ({ responseBodySize: 0 }))).responseBodySize; finished[u] = Date.now() - t0; bytesBy[u] = sz; });
  await page.addInitScript(() => {
    window.__bar = []; const tick = () => { const b = document.getElementById('loading-bar'); const t = document.getElementById('loading-text'); if (b) window.__bar.push({ t: performance.now(), v: Number(b.getAttribute('aria-valuenow')), text: t ? t.textContent : '' }); requestAnimationFrame(tick); };
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(tick));
  });
  await page.goto(BASE + '/?debug', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 240000 });
  const enabledAt = Date.now() - t0;
  const bar = await page.evaluate(() => window.__bar);
  const vals = bar.map((x) => x.v);
  let monotonic = true; for (let i = 1; i < vals.length; i++) if (vals[i] < vals[i - 1]) monotonic = false;
  const distinct = [...new Set(vals)];
  console.log(`  bar samples ${vals.length}, distinct ${distinct.length}: ${distinct.slice(0, 14).join(' ')}${distinct.length > 14 ? ' ...' : ''} (link ${KBPS} kbit/s, playable after ${enabledAt} ms)`);
  check('the loading bar never moves backwards', monotonic);
  check('the bar shows real in-between steps, not just 0 and 100', distinct.filter((v) => v > 0 && v < 85).length >= 3, distinct.join(','));
  check('the bar passes 90 while the world is built and ends at 100', distinct.includes(90) && vals[vals.length - 1] === 100, `last ${vals[vals.length - 1]}`);
  check('the text names the percentage while downloading', bar.some((x) => /Rewinding the lab… \d+%/.test(x.text)));
  // PAKO after the title
  await page.waitForFunction(() => window.__chagy.game.pakoAsset && window.__chagy.game.pakoAsset.source === 'glb', null, { timeout: 120000 }).catch(() => {});
  await page.waitForFunction(() => window.__chagy.game.squirrelGltf && window.__chagy.game.squirrelGltf.source === 'glb', null, { timeout: 120000 }).catch(() => {});
  const squirrel = Object.keys(finished).find((u) => /squirrel-.*\.glb/.test(u));
  const squirrelSource = await page.evaluate(() => window.__chagy.game.squirrelGltf.source);
  check('the squirrel\'s model arrives after the title is playable', squirrel && finished[squirrel] > enabledAt, `squirrel done at ${squirrel ? finished[squirrel] : 'never'} ms, title playable at ${enabledAt} ms`);
  check('and the game ends up with the real squirrel model', squirrelSource === 'glb', squirrelSource);
  const pako = Object.keys(finished).find((u) => /pako-.*\.glb/.test(u));
  const chagy = Object.keys(finished).find((u) => /chagy-.*\.glb/.test(u));
  const source = await page.evaluate(() => window.__chagy.game.pakoAsset.source);
  check('PAKO\'s model arrives after the title is playable', pako && finished[pako] > enabledAt, `pako done at ${pako ? finished[pako] : 'never'} ms, title playable at ${enabledAt} ms`);
  check('and the game ends up with the real PAKO model', source === 'glb', source);
  check('CHAGY is in before the title is playable', chagy && finished[chagy] <= enabledAt);
  const beforeTitle = Object.entries(finished).filter(([, t]) => t <= enabledAt).reduce((a, [u]) => a + (bytesBy[u] || 0), 0);
  console.log(`  bytes finished before the title was playable: ${beforeTitle}`);
  check('no page errors', errs.length === 0, errs.join('|').slice(0, 200));
  await browser.close(); srv.close();
  console.log(results.every(Boolean) ? 'ALL PASS' : `FAILED ${results.filter((x) => !x).length}`);
  process.exitCode = results.every(Boolean) ? 0 : 1;
})().catch((e) => { console.error('SCRIPT ERROR', e); srv.close(); process.exit(1); });
