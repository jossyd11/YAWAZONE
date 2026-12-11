// Peak memory over a three-minute run at 1080p (OpenGame's "Peak memory under 1.2 GB" warning), as far as this sandbox can tell.
// Reads the resident memory of the whole browser process tree every few seconds while the game is stepped for 3 game minutes
// (with synthetic input, god mode, a real frame every 5 game seconds) and also the JS heap.
// CAUTION: with no GPU the browser draws with SwiftShader on the CPU, which keeps the frame buffers in ordinary memory, so this number
// is an UPPER BOUND for a machine with a GPU, not a measurement of one.
// Usage: npm run build && node scripts/qa-memory.cjs [--minutes=3]
const http = require('http'); const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', 'dist'); const MIN = Number((process.argv.find((a) => a.startsWith('--minutes=')) || '--minutes=3').slice(10));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
function treeRssMb(rootPid) {
  const rows = execSync('ps -eo pid=,ppid=,rss=', { encoding: 'utf8' }).trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const kids = new Map(); for (const [pid, ppid] of rows) { if (!kids.has(ppid)) kids.set(ppid, []); kids.get(ppid).push(pid); }
  const rss = new Map(rows.map(([pid, , r]) => [pid, r]));
  let total = 0; const stack = [rootPid]; while (stack.length) { const p = stack.pop(); total += rss.get(p) || 0; for (const k of kids.get(p) || []) stack.push(k); }
  return total / 1024;
}
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  // the browser's main process: a chrome process that is not a child "--type=" one (newer Playwright has no browser.process())
  const pid = execSync('ps -eo pid=,args=', { encoding: 'utf8' }).split('\n').map((l) => l.trim()).filter((l) => /chrom/i.test(l) && !/--type=/.test(l) && /remote-debugging/.test(l)).map((l) => Number(l.split(/\s+/)[0])).sort((a, b) => b - a)[0];
  if (!pid) throw new Error('could not find the browser process');
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('chagy.profile', JSON.stringify({ v: 2, tutorialDone: true })); } catch (e) { /* ignore */ } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${srv.address().port}/?debug`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 240000 });
  await page.waitForTimeout(1000);
  const quality = await page.evaluate(() => window.__chagy.game.gr.quality);
  const samples = [{ t: 'title', rss: treeRssMb(pid), heap: await page.evaluate(() => performance.memory.usedJSHeapSize / 1048576) }];
  await page.evaluate(() => document.getElementById('btn-start').click());
  await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 });
  for (let m = 0; m < MIN * 12; m++) { // 5 game seconds per round
    await page.evaluate((round) => {
      const g = window.__chagy.game; const key = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, key: c, bubbles: true }));
      if (round === 0) { key('keydown', 'KeyW'); window.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 960, clientY: 400, pointerType: 'mouse', bubbles: true })); }
      if (round % 4 === 0) { key('keyup', 'KeyW'); key('keydown', ['KeyA', 'KeyS', 'KeyD', 'KeyW'][(round / 4) % 4]); key('keydown', 'Digit' + (1 + (round % 7))); key('keyup', 'Digit' + (1 + (round % 7))); }
      if (round === 24) { window.__chagy.setTier(4); }
      for (let i = 0; i < 300; i++) { if (!g.p.dead) g.p.hp = g.maxHp; if (g.debt.value > 60) g.debt.value = 60; window.__chagy.soakFrame(1 / 60); }
      g.visuals(0.016); g.gr.render();
    }, m);
    if (m % 2 === 1) samples.push({ t: `${((m + 1) * 5 / 60).toFixed(1)} min`, rss: treeRssMb(pid), heap: await page.evaluate(() => { if (window.gc) window.gc(); return performance.memory.usedJSHeapSize / 1048576; }) });
  }
  const peakRss = Math.max(...samples.map((s) => s.rss)); const peakHeap = Math.max(...samples.map((s) => s.heap));
  console.log(JSON.stringify({ viewport: '1920x1080', quality, minutes: MIN, peakBrowserTreeRssMb: Math.round(peakRss), peakJsHeapMb: +peakHeap.toFixed(1), titleRssMb: Math.round(samples[0].rss), samples: samples.map((s) => `${s.t}: ${Math.round(s.rss)} MB total, ${s.heap.toFixed(0)} MB heap`), errors: errs }, null, 2));
  // not a pass or fail: software drawing keeps the frame buffers in ordinary memory, so only the shape of the curve and the JS heap say anything
  console.log(`INFO peak browser memory with software drawing: ${Math.round(peakRss)} MB (title ${Math.round(samples[0].rss)} MB, growth over the run ${Math.round(peakRss - samples[1].rss)} MB); JS heap peak ${peakHeap.toFixed(0)} MB. OpenGame's 1.2 GB warning cannot be judged without a GPU.`);
  await browser.close(); srv.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); srv.close(); process.exit(1); });
