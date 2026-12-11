// QA: offline reload with the service worker (needs ?debug&sw). Usage: npm run build && node scripts/qa-offline.cjs
// Browser verification of SPEC 7 slice A: settings, rebinding, volume, shake, credits, tutorial, offline.
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const ROOT = require('path').resolve(__dirname, '..', 'dist');
const SHOTS = require('os').tmpdir();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const results = []; const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`); };
const jsClick = (page, sel) => page.evaluate((x) => document.querySelector(x).click(), sel);
const q = (page, fn, arg) => page.evaluate(fn, arg);
const profile = (page) => q(page, () => JSON.parse(localStorage.getItem('chagy.profile') || 'null'));
const keyBtn = (page, label) => page.evaluate((l) => { const r = [...document.querySelectorAll('.set-key-row')].find((x) => x.firstChild.textContent === l); return r.lastChild.textContent; }, label);
const clickKeyBtn = (page, label) => page.evaluate((l) => [...document.querySelectorAll('.set-key-row')].find((x) => x.firstChild.textContent === l).lastChild.click(), label);
async function openGame(browser, ctx, size) {
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.setViewportSize(size);
  await page.goto(BASE + '/?debug&sw', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.waitForTimeout(1000);
  return { page, errs };
}
let BASE;
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); BASE = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('crash', () => console.log('PAGE CRASH')); page.on('close', () => console.log('PAGE CLOSED'));
  page.on('console', (m) => { if (/error|sw\]/i.test(m.text())) console.log('console:', m.text().slice(0, 200)); });
  await page.goto(BASE + '/?debug&sw', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.waitForTimeout(25000);
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.waitForTimeout(2000);
  console.log('controlled', await q(page, () => !!navigator.serviceWorker.controller), 'regs', await q(page, async () => (await navigator.serviceWorker.getRegistrations()).length));
  await q(page, () => { const k = localStorage; k.setItem('chagy.profile', JSON.stringify({ v: 1, volume: { master: 1, music: 1, sfx: 1 }, shake: null, keys: { dash: 'KeyT' }, tutorialDone: true })); });
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'commit' });
  const ok = await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 }).then(() => true).catch(() => false);
  check('offline reload boots', ok);
  if (ok) { await jsClick(page, '#btn-settings'); await page.waitForTimeout(300); check('offline: settings opens, saved key kept', (await keyBtn(page, 'Dash')) === 'T'); }
  await browser.close(); srv.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); srv.close(); process.exit(1); });
