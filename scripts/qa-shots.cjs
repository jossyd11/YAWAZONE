// Stills of the real game at 1920x1080 for the game page and the demo storyboard (SPEC 10). Each is a real frame, drawn by the game.
// With no GPU each takes a while. Usage: npm run build && node scripts/qa-shots.cjs <outdir>
const http = require('http'); const fs = require('fs'); const path = require('path'); const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', 'dist'); const OUT = path.resolve(process.argv[2] || 'shots'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
const q = (p, fn, a) => p.evaluate(fn, a);
// the camera follows the player a little each frame; after stepping the game without drawing, let it catch up before a shot
const SETTLE = () => { const g = window.__chagy.game; for (let i = 0; i < 120; i++) g.visuals(0.05); g.gr.render(); };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('chagy.profile', JSON.stringify({ v: 2, tutorialDone: true, progress: { coins: 640, earned: 900, owned: ['trail-amber', 'xhair-lime'], trail: 'trail-amber', crosshair: 'xhair-lime' } })); localStorage.setItem('chagy.quality', 'high'); } catch (e) { /* ignore */ } });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/?debug`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 240000 });
  await page.waitForFunction(() => window.__chagy.game.squirrelGltf.source === 'glb', null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `${name}.png`), timeout: 240000 }); console.log('shot', name); };
  await shot('01-title');
  await q(page, () => document.getElementById('btn-start').click());
  await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 });
  await page.waitForFunction(() => { const b = document.getElementById('banner'); const cs = getComputedStyle(b); return cs.transform === 'none' || Number(cs.opacity) === 0; }, null, { timeout: 60000 }).catch(() => {});
  // a few game seconds of fighting so there is something on screen
  await q(page, () => { const g = window.__chagy.game; const key = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, key: c, bubbles: true })); key('keydown', 'Digit1'); key('keyup', 'Digit1'); window.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: 1100, clientY: 380, pointerType: 'mouse', bubbles: true })); key('keydown', 'KeyW'); for (let i = 0; i < 1500; i++) { g.p.hp = g.maxHp; window.__chagy.soakFrame(1 / 60); if (i % 20 === 0) g.visuals(0.05); } });
  await q(page, SETTLE);
  await shot('02-run-hud');
  await q(page, () => { const g = window.__chagy.game; g.stats.kills = 8; g.bumpTier(); window.__chagy.soakFrame(1 / 60); window.__chagy.soakFrame(1 / 60); });
  await page.waitForFunction(() => !document.getElementById('upgrade').hidden, null, { timeout: 60000 }).catch(() => {});
  await q(page, SETTLE);
  await shot('03-upgrade-picker');
  await q(page, () => document.querySelector('#up-cards .up-card').click());
  await q(page, () => { const g = window.__chagy.game; window.__chagy.setTier(4); g.p.x = 92; g.p.z = -62; for (let i = 0; i < 900; i++) { g.p.hp = g.maxHp; window.__chagy.soakFrame(1 / 60); if (i % 20 === 0) g.visuals(0.05); } });
  await page.waitForFunction(() => window.__chagy.game.bossState === 'alive', null, { timeout: 120000 }).catch(() => {});
  await q(page, () => { for (let i = 0; i < 240; i++) { window.__chagy.game.p.hp = window.__chagy.game.maxHp; window.__chagy.soakFrame(1 / 60); } window.__chagy.pullBoss && window.__chagy.pullBoss(); window.__chagy.soakFrame(1 / 60); });
  await q(page, SETTLE);
  await shot('04-boss-lair');
  await q(page, () => { const g = window.__chagy.game; g.time = g.stats.started + 240; g.stats.score = 18450; g.stats.kills = 60; });
  await page.waitForFunction(() => { const b = window.__chagy.game.enemies.find((e) => e.kind === 'maru'); return !b || (!b.spawning && b.invuln <= 0); }, null, { timeout: 120000 }).catch(() => {});
  await q(page, () => window.__chagy.damageBoss(1e6));
  await page.waitForFunction(() => window.__chagy.game.phase === 'ended', null, { timeout: 300000 });
  await page.waitForTimeout(1500);
  await shot('05-results-victory');
  await q(page, () => document.getElementById('btn-boards') && 0);
  await browser.close(); srv.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); srv.close(); process.exit(1); });
