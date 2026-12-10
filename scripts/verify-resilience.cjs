// Browser checks for SPEC 8: graphics modes, caps, draw-call budgets, WebGL context loss, tab visibility, resize, pixel ratio and fullscreen.
// Usage: npm run build && node scripts/verify-resilience.cjs     (needs playwright via NODE_PATH, PLAYWRIGHT_BROWSERS_PATH)
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
const results = []; const check = (n, ok, x = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${x ? ' :: ' + x : ''}`); };
const q = (p, fn, a) => p.evaluate(fn, a);
let BASE;
async function open(browser, opts = {}, store = {}) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 }, serviceWorkers: 'block', ...opts });
  await ctx.addInitScript((s) => { try { localStorage.setItem('chagy.profile', JSON.stringify({ v: 2, tutorialDone: true })); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, store);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  await page.goto(BASE + '/?debug', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.waitForTimeout(500);
  return { page, ctx, errs };
}
const start = async (page) => { await q(page, () => document.getElementById('btn-start').click()); await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 }); await page.waitForTimeout(800); };
const frames = (page, n = 3) => page.evaluate(async (k) => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(() => r())); }, n);

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); BASE = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ---- P5: graphics modes
  {
    const { page, ctx, errs } = await open(browser);
    const label = () => q(page, () => document.getElementById('btn-quality').textContent);
    check('first visit starts in Auto on the device default', /^GRAPHICS: AUTO · (MEDIUM|LOW)$/.test(await label()), await label());
    const seen = [await label()];
    for (let i = 0; i < 4; i++) { await q(page, () => document.getElementById('btn-quality').click()); await page.waitForTimeout(400); seen.push(await label()); }
    console.log('  button cycle:', seen.join(' | '));
    check('the button cycles Auto, High, Medium, Low, Auto', /AUTO/.test(seen[0]) && seen[1] === 'GRAPHICS: HIGH' && seen[2] === 'GRAPHICS: MEDIUM' && seen[3] === 'GRAPHICS: LOW' && /AUTO/.test(seen[4]), seen.join(' | '));
    // a manual tier is saved and kept; Auto is saved as auto
    await q(page, () => document.getElementById('btn-quality').click()); await page.waitForTimeout(300); // high
    check('a chosen tier is saved', (await q(page, () => localStorage.getItem('chagy.quality'))) === 'high', await q(page, () => localStorage.getItem('chagy.quality')));
    await start(page);
    // the watcher: slow frames in a chosen tier change nothing
    const manual = await q(page, () => { const g = window.__chagy.game; for (let i = 0; i < 400; i++) g.watchFrameRate(0.05); return g.gr.quality; });
    check('a chosen tier is never lowered, however slow', manual === 'high', manual);
    // Auto: slow frames lower it, but only after the settling time and a full window, and at most three times
    const auto = await q(page, () => {
      const g = window.__chagy.game; g.qualityPref = 'auto'; g.lowerings = 0; g.applyQuality('high');
      const trace = [];
      const feed = (n) => { for (let i = 0; i < n; i++) g.watchFrameRate(0.05); trace.push(g.gr.quality); };
      feed(20); // 1 s of slow frames: still settling
      feed(125); // the rest of the 2 s settling (40 frames of 50 ms) and one 5 s window (100 frames): one step down
      feed(10); // settling again after the change
      feed(135); // a second window
      feed(400); // nothing left to lower
      return { trace, lowerings: g.lowerings, saved: localStorage.getItem('chagy.quality') };
    });
    check('Auto waits for a window, then steps down one tier at a time to low', auto.trace.join('>') === 'high>medium>medium>low>low', auto.trace.join('>'));
    check('Auto does not save what it chose', auto.saved === 'high' || auto.saved === 'auto', auto.saved);
    const fine = await q(page, () => { const g = window.__chagy.game; g.qualityPref = 'auto'; g.lowerings = 0; g.applyQuality('high'); for (let i = 0; i < 1000; i++) g.watchFrameRate(1 / 60); return g.gr.quality; });
    check('Auto leaves a device that holds 60 fps alone', fine === 'high', fine);
    check('no page errors', errs.length === 0, errs.join('|').slice(0, 200));
    await ctx.close();
    // manual choice survives a reload; Auto is the default after clearing
    const o = await open(browser, {}, { 'chagy.quality': 'low' });
    check('a saved tier is used after a reload', /GRAPHICS: LOW/.test(await q(o.page, () => document.getElementById('btn-quality').textContent)));
    await o.ctx.close();
  }

  // ---- P6: caps and the draw-call budget
  {
    const { page, ctx, errs } = await open(browser);
    await start(page);
    const probe = async (tier) => q(page, (t) => {
      const g = window.__chagy.game; g.applyQuality(t);
      const info = g.gr.renderer.info; info.autoReset = false; info.reset();
      g.gr.render();
      const calls = info.render.calls; info.autoReset = true;
      return { calls, bulletCap: g.bulletCap, particleCap: g.fx.particles.cap, decalCap: g.decals.cap };
    }, tier);
    const caps = { high: { particles: 2600, decals: 700, bullets: 240, drawCalls: 190 }, medium: { particles: 1800, decals: 500, bullets: 160, drawCalls: 180 }, low: { particles: 1000, decals: 300, bullets: 100, drawCalls: 140 } };
    for (const tier of ['high', 'medium', 'low']) {
      await page.waitForTimeout(1500);
      const r = await probe(tier);
      console.log(`  ${tier}:`, JSON.stringify(r));
      check(`${tier}: caps applied (bullets ${caps[tier].bullets}, particles ${caps[tier].particles}, decals ${caps[tier].decals})`, r.bulletCap === caps[tier].bullets && r.particleCap === caps[tier].particles && r.decalCap === caps[tier].decals);
      check(`${tier}: draw calls ${r.calls} within the budget ${caps[tier].drawCalls}`, r.calls <= caps[tier].drawCalls);
    }
    // the bullet cap holds under a flood, and the idle pool is bounded
    const flood = await q(page, () => {
      const g = window.__chagy.game; g.applyQuality('low');
      for (let i = 0; i < 500; i++) { const mesh = g.acquireBullet(0xffffff, false, 1); g.pushBullet({ mesh, x: 0, y: 1, vy: 0, oy: 1, z: 0, vx: 0, vz: 0, life: 4, dmg: 1, pierce: 0, hit: new Set(), echo: false, hostile: false, debt: 0, r: 0.2 }); }
      const alive = g.bullets.length;
      g.resetWorld();
      return { alive, pool: g.bulletPool.length, sceneChildren: g.gr.scene.children.length };
    });
    check('500 shots at once leave at most the tier cap alive (low: 100)', flood.alive === 100, JSON.stringify(flood));
    check('the idle bullet pool stays at or under 96', flood.pool <= 96, String(flood.pool));
    const decals = await q(page, () => { const g = window.__chagy.game; g.applyQuality('low'); for (let i = 0; i < 2000; i++) g.decals.add('pit', i, 0, 0, 1); return g.decals.head; });
    check('decals wrap inside the tier cap (head under 300)', decals < 300, String(decals));
    const parts = await q(page, () => { const g = window.__chagy.game; g.applyQuality('low'); const P = g.fx.particles; for (let i = 0; i < 5000; i++) g.fx.mote(0, 1, 0, 0xffffff, 0.1, 5); return P.cursor; });
    check('particles wrap inside the tier cap (cursor under 1000)', parts < 1000, String(parts));
    check('no page errors', errs.length === 0, errs.join('|').slice(0, 200));
    await ctx.close();
  }

  // ---- P7: WebGL context loss
  {
    const { page, ctx, errs } = await open(browser);
    await start(page);
    const loseExt = () => q(page, () => { const gl = window.__chagy.game.gr.renderer.getContext(); window.__lose = gl.getExtension('WEBGL_lose_context'); return !!window.__lose; });
    check('the WEBGL_lose_context extension is available for the test', await loseExt());
    const tier0 = await q(page, () => window.__chagy.game.gr.quality);
    await q(page, () => window.__lose.loseContext());
    await page.waitForTimeout(800);
    const lost = await q(page, () => ({ lost: window.__chagy.game.gr.renderer.getContext().isContextLost(), phase: window.__chagy.game.phase, notice: (document.getElementById('gfx-lost') || {}).hidden === false, text: (document.getElementById('gfx-lost') || {}).textContent }));
    check('after a loss the run is paused and the player is told', lost.lost && lost.phase === 'paused' && lost.notice, JSON.stringify(lost));
    const t0 = await q(page, () => window.__chagy.game.time); await page.waitForTimeout(1500);
    check('nothing is stepped or drawn while it is lost', (await q(page, () => window.__chagy.game.time)) === t0);
    check('no errors while it is lost', errs.length === 0, errs.join('|').slice(0, 300));
    await q(page, () => window.__lose.restoreContext());
    await page.waitForFunction(() => !window.__chagy.game.gr.renderer.getContext().isContextLost(), null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const back = await q(page, () => { const g = window.__chagy.game; g.gr.render(); const gl = g.gr.renderer.getContext(); const px = new Uint8Array(4); gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px: [...px], notice: (document.getElementById('gfx-lost') || {}).hidden, tier: g.gr.quality, losses: g.contextLosses }; });
    check('after the context returns it draws again (the centre pixel is not empty)', back.px[3] > 0 && back.px.slice(0, 3).some((v) => v > 0), JSON.stringify(back));
    check('the notice is gone and the tier is kept after the first loss', back.notice === true && back.tier === tier0 && back.losses === 1, JSON.stringify(back));
    // second loss: the tier steps down
    await q(page, () => window.__lose.loseContext()); await page.waitForTimeout(600);
    await q(page, () => window.__lose.restoreContext());
    await page.waitForFunction(() => !window.__chagy.game.gr.renderer.getContext().isContextLost(), null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const second = await q(page, () => { const g = window.__chagy.game; g.gr.render(); return { tier: g.gr.quality, losses: g.contextLosses, toast: document.getElementById('toast').textContent }; });
    check('after a second loss the tier steps down', second.losses === 2 && second.tier !== tier0 || tier0 === 'low', JSON.stringify(second));
    // and the game still plays on
    await q(page, () => document.getElementById('btn-resume').click()); await page.waitForTimeout(500);
    const t1 = await q(page, () => window.__chagy.game.time);
    await page.waitForFunction((t) => window.__chagy.game.time > t + 0.2, t1, { timeout: 120000 }).then(() => check('the run resumes and time moves again', true)).catch(() => check('the run resumes and time moves again', false));
    check('no page errors after the restore', errs.length === 0, errs.join('|').slice(0, 300));
    await ctx.close();
    // a loss on the title screen
    const t = await open(browser);
    await q(t.page, () => { const gl = window.__chagy.game.gr.renderer.getContext(); window.__lose = gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await t.page.waitForTimeout(800);
    await q(t.page, () => window.__lose.restoreContext());
    await t.page.waitForFunction(() => !window.__chagy.game.gr.renderer.getContext().isContextLost(), null, { timeout: 30000 });
    await t.page.waitForTimeout(1500);
    check('a loss and restore on the title screen leaves the game working', (await q(t.page, () => window.__chagy.game.phase)) === 'title' && t.errs.length === 0, t.errs.join('|').slice(0, 200));
    await t.ctx.close();
  }

  // ---- P8: tab visibility
  {
    const { page, ctx, errs } = await open(browser);
    await start(page);
    await q(page, () => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(500);
    const ph = await q(page, () => window.__chagy.game.phase);
    const r0 = await q(page, () => window.__chagy.game.gr.renderer.info.render.frame); const t0 = await q(page, () => window.__chagy.game.time);
    await page.waitForTimeout(2500);
    const r1 = await q(page, () => window.__chagy.game.gr.renderer.info.render.frame); const t1 = await q(page, () => window.__chagy.game.time);
    check('a hidden tab pauses the run', ph === 'paused', ph);
    check('a hidden tab draws and steps nothing', r1 === r0 && t1 === t0, `frames ${r0}->${r1} time ${t0}->${t1}`);
    await q(page, () => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(2500);
    const r2 = await q(page, () => window.__chagy.game.gr.renderer.info.render.frame);
    check('drawing starts again when the tab is shown (the run stays paused)', r2 > r1 && (await q(page, () => window.__chagy.game.phase)) === 'paused', `${r1}->${r2}`);
    check('no page errors', errs.length === 0, errs.join('|').slice(0, 200));
    await ctx.close();
  }

  // ---- P9: resize, pixel ratio, fullscreen
  {
    const { page, ctx, errs } = await open(browser, { deviceScaleFactor: 1 });
    await start(page);
    const wrap = () => q(page, () => { const g = window.__chagy.game; window.__sets = 0; const c = g.gr.composer; if (!c.__wrapped) { const o = c.setSize.bind(c); c.setSize = (w, h) => { window.__sets++; return o(w, h); }; c.__wrapped = true; } });
    await wrap();
    await q(page, () => { window.__sets = 0; for (let i = 0; i < 60; i++) window.dispatchEvent(new Event('resize')); });
    await frames(page, 4);
    const burst = await q(page, () => window.__sets);
    check('60 resize events in one tick rebuild the render targets once at most', burst <= 1, String(burst));
    await q(page, () => { window.__sets = 0; });
    await page.setViewportSize({ width: 1000, height: 600 }); await frames(page, 4);
    const sized = await q(page, () => { const g = window.__chagy.game; const c = g.gr.renderer.domElement; return { cw: c.width, ch: c.height, pr: g.gr.renderer.getPixelRatio(), w: innerWidth, h: innerHeight, aspect: +g.gr.camera.aspect.toFixed(3), sets: window.__sets }; });
    check('a window resize resizes the canvas and camera', sized.cw === Math.round(sized.w * sized.pr) && sized.ch === Math.round(sized.h * sized.pr) && Math.abs(sized.aspect - sized.w / sized.h) < 0.01, JSON.stringify(sized));
    await q(page, () => { window.__sets = 0; });
    await frames(page, 4); await q(page, () => window.dispatchEvent(new Event('resize'))); await frames(page, 4);
    check('a resize with the same size does nothing', (await q(page, () => window.__sets)) === 0);
    // device pixel ratio (browser zoom or another screen)
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 600, deviceScaleFactor: 2, mobile: false });
    // a real zoom fires `resize` (the window's pixel size changes); the emulation used here does not, so send it. The
    // (resolution) media query path, for a move to another screen, is not fired by this emulation and is not tested.
    await page.waitForTimeout(500); await q(page, () => window.dispatchEvent(new Event('resize'))); await frames(page, 4);
    const dpr2 = await q(page, () => { const g = window.__chagy.game; return { pr: g.gr.renderer.getPixelRatio(), dpr: devicePixelRatio, tier: g.gr.quality, canvasW: g.gr.renderer.domElement.width, w: innerWidth }; });
    console.log('  after a pixel-ratio change:', JSON.stringify(dpr2));
    const expectPr = Math.min(dpr2.dpr, { high: 2, medium: 1.5, low: 1 }[dpr2.tier]);
    check('a pixel-ratio change is picked up (capped by the tier)', dpr2.dpr === 2 && dpr2.pr === expectPr && dpr2.canvasW === Math.round(dpr2.w * dpr2.pr), JSON.stringify(dpr2));
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    // fullscreen
    await page.evaluate(() => { window.__fs = 0; document.addEventListener('fullscreenchange', () => { window.__fs++; }); document.body.addEventListener('click', () => document.documentElement.requestFullscreen().catch(() => {}), { once: true }); });
    await page.mouse.click(300, 200); await page.waitForTimeout(1500); await frames(page, 4);
    const fs1 = await q(page, () => ({ fs: !!document.fullscreenElement, events: window.__fs, w: innerWidth, h: innerHeight, cw: window.__chagy.game.gr.renderer.domElement.width, pr: window.__chagy.game.gr.renderer.getPixelRatio() }));
    console.log('  fullscreen:', JSON.stringify(fs1));
    if (fs1.fs) {
      check('entering fullscreen resizes the canvas to the screen', fs1.cw === Math.round(fs1.w * fs1.pr), JSON.stringify(fs1));
      await q(page, () => document.exitFullscreen()); await page.waitForTimeout(1200); await frames(page, 4);
      const fs2 = await q(page, () => ({ w: innerWidth, cw: window.__chagy.game.gr.renderer.domElement.width, pr: window.__chagy.game.gr.renderer.getPixelRatio() }));
      check('leaving fullscreen resizes it back', fs2.cw === Math.round(fs2.w * fs2.pr), JSON.stringify(fs2));
    } else {
      console.log('  (this headless browser did not enter fullscreen; the fullscreenchange path is checked by dispatching the event after a viewport change)');
      await page.setViewportSize({ width: 1280, height: 720 });
      await q(page, () => document.dispatchEvent(new Event('fullscreenchange'))); await frames(page, 4);
      const e = await q(page, () => ({ w: innerWidth, cw: window.__chagy.game.gr.renderer.domElement.width, pr: window.__chagy.game.gr.renderer.getPixelRatio() }));
      check('a fullscreenchange event resizes the canvas (simulated)', e.cw === Math.round(e.w * e.pr), JSON.stringify(e));
    }
    check('no page errors', errs.length === 0, errs.join('|').slice(0, 200));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(results.every(Boolean) ? 'ALL PASS' : `FAILED ${results.filter((x) => !x).length}`);
  process.exitCode = results.every(Boolean) ? 0 : 1;
})().catch((e) => { console.error('SCRIPT ERROR', e); srv.close(); process.exit(1); });
