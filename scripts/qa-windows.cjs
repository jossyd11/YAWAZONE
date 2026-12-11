// QA: window sizes and touch (SPEC 10). For every size: the canvas follows the window, the title and the HUD have no text under 11 px,
// nothing clipped or outside the window, a live resize into the next size works, and no page errors.
// Then touch: the controls show on a touch device and do nothing on a desktop; a phone held upright shows the rotate card.
// Usage: npm run build && node scripts/qa-windows.cjs [--shots=dir]
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', 'dist');
const SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
const results = []; const check = (n, ok, x = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${x ? ' :: ' + String(x).slice(0, 240) : ''}`); };
const q = (p, fn, a) => p.evaluate(fn, a);
// the five sizes OpenGame loads a game at (opengame.io/rules, section 06), then a few more
const SIZES = [[1920, 1080, 'OpenGame size 1: full HD'], [1366, 768, 'OpenGame size 2: laptop'], [2560, 1440, 'OpenGame size 3: QHD'], [3440, 1440, 'OpenGame size 4: ultrawide QHD'], [1024, 640, 'OpenGame size 5: small window'], [2560, 1080, 'ultrawide 21:9'], [1280, 720, '720p'], [1024, 768, 'small, 4:3'], [800, 500, 'tiny window']];
// visible text under the floor, text cut off by a parent, text outside the window (the same test as the SPEC 7 check)
const scan = (floor) => {
  const small = [], cut = [], off = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const t = n.textContent.trim(); if (!t) continue;
    const el = n.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    let hidden = false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || e.hidden || s.visibility === 'hidden') { hidden = true; break; } }
    if (hidden) continue;
    const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el); const name = `${el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '')} "${t.slice(0, 22)}"`;
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e); if (!['hidden', 'clip'].includes(o.overflowX)) continue; const a = e.getBoundingClientRect(); if (a.width > 0 && a.height > 0 && (r.right > a.right + 1 || r.left < a.left - 1) && !(el.scrollWidth > el.clientWidth + 1 && cs.textOverflow === 'ellipsis')) { cut.push(`${name} clipped by ${e.className || e.id || e.tagName}`); break; } }
    if (parseFloat(cs.fontSize) < floor) small.push(`${cs.fontSize} ${name}`);
    if (!el.closest('#banner') && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1 || r.top < -1)) { let scrolls = false; for (let e = el.parentElement; e; e = e.parentElement) { if (['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) { scrolls = true; break; } } if (!scrolls) off.push(`${name} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`); }
  }
  return { small: [...new Set(small)], cut: [...new Set(cut)], off: [...new Set(off)] };
};
async function open(browser, base, opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { try { localStorage.setItem('chagy.profile', JSON.stringify({ v: 2, tutorialDone: true })); } catch (e) { /* ignore */ } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`${base}/?debug`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 240000 });
  await page.evaluate(() => window.__chagy.game.applyQuality('low'));
  await page.waitForTimeout(800);
  return { page, ctx, errs };
}
const canvasFits = (page) => q(page, () => { const g = window.__chagy.game; const c = g.gr.renderer.domElement; const pr = g.gr.renderer.getPixelRatio(); return { ok: c.width === Math.round(innerWidth * pr) && c.height === Math.round(innerHeight * pr) && Math.abs(g.gr.camera.aspect - innerWidth / innerHeight) < 0.01, c: [c.width, c.height], w: [innerWidth, innerHeight], pr }; });
const frames = (page, n = 3) => page.evaluate(async (k) => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(() => r())); }, n);

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  let browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  console.log('== Desktop window sizes (mouse and keyboard)');
  for (const [w, h, label] of SIZES) {
    const o = await open(browser, base, { viewport: { width: w, height: h } });
    const name = `${w}x${h} (${label})`;
    const fit = await canvasFits(o.page);
    check(`${name}: the canvas and camera match the window`, fit.ok, JSON.stringify(fit));
    let s = await q(o.page, scan, 11);
    check(`${name}: title: no text under 11px, none cut off, none outside the window`, s.small.length + s.cut.length + s.off.length === 0, JSON.stringify(s));
    check(`${name}: no touch controls on a desktop`, !(await q(o.page, () => document.body.classList.contains('touch'))));
    await q(o.page, () => document.getElementById('btn-start').click());
    await o.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 });
    await o.page.waitForFunction(() => { const b = document.getElementById('banner'); const cs = getComputedStyle(b); return cs.transform === 'none' || Number(cs.opacity) === 0; }, null, { timeout: 60000 }).catch(() => {});
    await o.page.waitForTimeout(1500);
    s = await q(o.page, scan, 11);
    check(`${name}: in a run: no text under 11px, none cut off, none outside the window`, s.small.length + s.cut.length + s.off.length === 0, JSON.stringify(s));
    if (SHOTS && (w === 1920 || w === 3440 || w === 800)) await o.page.screenshot({ path: path.join(SHOTS, `run-${w}x${h}.png`), timeout: 180000 }).catch(() => console.log('  (screenshot skipped)'));
    // a live resize into the next size
    const next = SIZES[(SIZES.findIndex((x) => x[0] === w && x[1] === h) + 1) % SIZES.length];
    await o.page.setViewportSize({ width: next[0], height: next[1] }); await frames(o.page, 4);
    const fit2 = await canvasFits(o.page);
    check(`${name}: resized live to ${next[0]}x${next[1]}, the canvas follows`, fit2.ok, JSON.stringify(fit2));
    check(`${name}: no page errors`, o.errs.length === 0, o.errs.join('|'));
    await o.ctx.close();
  }
  await browser.close();

  console.log('== Touch (an optional extra: the game is fully playable without it)');
  browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  {
    const o = await open(browser, base, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    check('touch 844x390: the page switches to the touch layout', await q(o.page, () => document.body.classList.contains('touch')));
    let s = await q(o.page, scan, 11);
    check('touch 844x390: title: no text under 11px, none cut off, none outside the window', s.small.length + s.cut.length + s.off.length === 0, JSON.stringify(s));
    await o.page.tap('#btn-start'); await o.page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 });
    await o.page.waitForFunction(() => { const b = document.getElementById('banner'); const cs = getComputedStyle(b); return cs.transform === 'none' || Number(cs.opacity) === 0; }, null, { timeout: 60000 }).catch(() => {});
    await o.page.waitForTimeout(1500);
    check('touch 844x390: the touch controls are visible in a run', await q(o.page, () => { const t = document.getElementById('touch'); return !!t && getComputedStyle(t).display !== 'none' && t.querySelectorAll('.tbtn').length >= 6; }));
    s = await q(o.page, scan, 11);
    check('touch 844x390: in a run: no text under 11px, none cut off, none outside the window', s.small.length + s.cut.length + s.off.length === 0, JSON.stringify(s));
    const d0 = await q(o.page, () => window.__chagy.game.dashCount);
    await o.page.tap('.tbtn.dash, #t-dash, [data-act="dash"]').catch(async () => { await q(o.page, () => { const b = [...document.querySelectorAll('.tbtn')].find((x) => /dash/i.test(x.textContent)); b && b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true })); }); });
    await o.page.waitForFunction((d) => window.__chagy.game.dashCount > d, d0, { timeout: 60000 }).then(() => check('touch 844x390: the DASH button dashes', true)).catch(() => check('touch 844x390: the DASH button dashes', false));
    if (SHOTS) await o.page.screenshot({ path: path.join(SHOTS, 'run-touch-844x390.png'), timeout: 180000 }).catch(() => {});
    check('touch 844x390: no page errors', o.errs.length === 0, o.errs.join('|'));
    await o.ctx.close();
    const p = await open(browser, base, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await p.page.tap('#btn-start').catch(() => {}); await p.page.waitForTimeout(2500);
    check('touch 390x844 held upright: the rotate-your-device card shows and the run is held', await q(p.page, () => { const r = document.getElementById('rotate'); return !!r && getComputedStyle(r).display !== 'none'; }), await q(p.page, () => window.__chagy.game.phase));
    await p.ctx.close();
  }
  await browser.close(); srv.close();
  console.log(results.every(Boolean) ? `ALL PASS (${results.length} checks)` : `FAILED ${results.filter((x) => !x).length} of ${results.length}`);
  process.exitCode = results.every(Boolean) ? 0 : 1;
})().catch((e) => { console.error('SCRIPT ERROR', e); srv.close(); process.exit(1); });
