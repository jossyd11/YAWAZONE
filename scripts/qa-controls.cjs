// QA: controls (keyboard rebinding, volume, shake, credits, tutorial, pause, 1024x640 fit). Copied from the SPEC 7 check and kept in the repo. Usage: npm run build && node scripts/qa-controls.cjs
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
  await page.goto(BASE + '/?debug', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.waitForTimeout(1000);
  return { page, errs };
}
let BASE;
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); BASE = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let { page, errs } = await openGame(browser, ctx, { width: 1280, height: 720 });

  // 1. open Settings from the title
  await jsClick(page, '#btn-settings'); await page.waitForTimeout(300);
  check('settings opens from title', !(await q(page, () => document.getElementById('settings-overlay').hidden)));
  await page.screenshot({ path: `${SHOTS}/settings-1280.png` });
  check('17 key rows listed', (await q(page, () => document.querySelectorAll('.set-key-row').length)) === 17);
  check('dash shows SPACE by default', (await keyBtn(page, 'Dash')) === 'SPACE');

  // 2. rebind
  await clickKeyBtn(page, 'Dash'); await page.waitForTimeout(150);
  check('capture prompt shown', (await keyBtn(page, 'Dash')).startsWith('PRESS A KEY'));
  await page.keyboard.press('Digit3'); await page.waitForTimeout(150);
  check('digit refused, still capturing', (await keyBtn(page, 'Dash')).startsWith('PRESS A KEY'), await q(page, () => document.getElementById('set-status').textContent));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  check('Esc cancels capture, overlay stays open', (await keyBtn(page, 'Dash')) === 'SPACE' && !(await q(page, () => document.getElementById('settings-overlay').hidden)));
  await clickKeyBtn(page, 'Dash'); await page.keyboard.press('KeyT'); await page.waitForTimeout(200);
  check('dash rebound to T', (await keyBtn(page, 'Dash')) === 'T' && (await profile(page))?.keys?.dash === 'KeyT');
  await clickKeyBtn(page, 'Melee swing'); await page.keyboard.press('KeyT'); await page.waitForTimeout(200);
  check('conflict swaps: melee T, dash F', (await keyBtn(page, 'Melee swing')) === 'T' && (await keyBtn(page, 'Dash')) === 'F');
  await jsClick(page, '#set-keys-reset'); await page.waitForTimeout(200);
  check('reset restores SPACE and F', (await keyBtn(page, 'Dash')) === 'SPACE' && (await keyBtn(page, 'Melee swing')) === 'F');
  await clickKeyBtn(page, 'Dash'); await page.keyboard.press('KeyT'); await page.waitForTimeout(200);

  // 3. volume and shake
  await page.evaluate(() => { const i = document.getElementById('vol-master'); i.value = '40'; i.dispatchEvent(new Event('input', { bubbles: true })); const m = document.getElementById('vol-music'); m.value = '0'; m.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(200);
  let pr = await profile(page);
  check('volume saved as multipliers', Math.abs(pr.volume.master - 0.4) < 1e-6 && pr.volume.music === 0 && pr.volume.sfx === 1, JSON.stringify(pr.volume));
  await jsClick(page, '#set-shake'); await page.waitForTimeout(150);
  const shakeBefore = (await profile(page)).shake;
  check('shake toggled and saved', shakeBefore === true || shakeBefore === false, String(shakeBefore) + ' ' + await q(page, () => document.getElementById('set-shake').textContent));
  // make it explicitly OFF
  if ((await profile(page)).shake !== false) { await jsClick(page, '#set-shake'); await page.waitForTimeout(150); }
  check('shake is OFF', (await profile(page)).shake === false && /OFF/.test(await q(page, () => document.getElementById('set-shake').textContent)));
  check('game applied shake setting', (await q(page, () => window.__chagy.game.shakeSetting)) === false);

  // 4. credits layering
  await jsClick(page, '#set-credits'); await page.waitForTimeout(200);
  check('credits open above settings', !(await q(page, () => document.getElementById('credits-overlay').hidden)));
  await page.screenshot({ path: `${SHOTS}/credits-1280.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('Esc closes credits only', (await q(page, () => document.getElementById('credits-overlay').hidden)) && !(await q(page, () => document.getElementById('settings-overlay').hidden)));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('second Esc closes settings', await q(page, () => document.getElementById('settings-overlay').hidden));

  // 5. persists across reload
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => window.__chagy && !document.getElementById('btn-start').disabled, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  pr = await profile(page);
  check('settings survive reload', pr.keys.dash === 'KeyT' && pr.shake === false && Math.abs(pr.volume.master - 0.4) < 1e-6);
  check('game re-applied them', (await q(page, () => window.__chagy.game.shakeSetting)) === false);

  // 6. start run: audio levels, tutorial, rebound key
  await jsClick(page, '#btn-start');
  await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  const gains = await q(page, () => { const a = window.__chagy.game.audio; return a.master ? { master: a.master.gain.value, music: a.music.gain.value, sfx: a.sfx.gain.value } : null; });
  console.log('gains', JSON.stringify(gains));
  check('music bus silenced by volume 0', gains && gains.music < 0.001);
  check('master bus follows volume 40%', gains && gains.master > 0 && gains.master < 0.9 * 1, JSON.stringify(gains));
  check('tutorial shown on first run', !(await q(page, () => document.getElementById('tutorial').hidden)), await q(page, () => document.getElementById('tut-text').textContent));
  check('no plain start hint in the toast', !/PRESS 1 TO MATERIALIZE/.test(await q(page, () => document.getElementById('toast').textContent)));
  await page.screenshot({ path: `${SHOTS}/tutorial-move-1280.png`, timeout: 90000 }).catch(() => console.log('screenshot skipped (software GL)'));
  const dashes = () => q(page, () => window.__chagy.game.dashCount);
  const tut = () => q(page, () => document.getElementById('tut-text').textContent);
  // physical keys: old key does nothing, new key dashes
  await page.keyboard.down('Space'); await page.waitForTimeout(900); await page.keyboard.up('Space'); await page.waitForTimeout(500);
  check('old dash key (Space) does nothing', (await dashes()) === 0);
  await page.keyboard.down('KeyT'); await page.waitForTimeout(900); await page.keyboard.up('KeyT'); await page.waitForTimeout(800);
  check('new dash key (T) dashes', (await dashes()) >= 1, String(await dashes()));
  // tutorial: walk
  await page.keyboard.down('KeyW'); await page.waitForFunction(() => /MATERIALIZE/.test(document.getElementById('tut-text').textContent), null, { timeout: 90000 }).catch(() => {});
  await page.keyboard.up('KeyW');
  check('walking advances to weapon step', /MATERIALIZE/.test(await tut()), await tut());
  await page.keyboard.press('Digit1'); await page.waitForTimeout(300);
  await page.waitForFunction(() => /CLICK TO FIRE/.test(document.getElementById('tut-text').textContent), null, { timeout: 30000 }).catch(() => {});
  check('arming advances to fire step', /CLICK TO FIRE/.test(await tut()), await tut());
  await page.waitForFunction(() => window.__chagy.game.arsenal.canFire(), null, { timeout: 240000 }).catch(() => {});
  await page.mouse.move(700, 300); await page.mouse.down();
  await page.waitForFunction(() => window.__chagy.game.stats.shots > 0, null, { timeout: 120000 }).catch(() => {});
  await page.mouse.up();
  await page.waitForFunction(() => /DASH/.test(document.getElementById('tut-text').textContent), null, { timeout: 30000 }).catch(() => {});
  check('firing advances to dash step with the rebound key', /PRESS T TO DASH/.test(await tut()), await tut());
  await page.screenshot({ path: `${SHOTS}/tutorial-dash-1280.png`, timeout: 90000 }).catch(() => console.log('screenshot skipped'));
  // keys inside the overlay do not reach the game: pause, open settings, press T
  const d0 = await dashes();
  await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__chagy.game.phase === 'paused', null, { timeout: 60000 }).catch(() => {});
  await jsClick(page, '#btn-settings2'); await page.waitForTimeout(300);
  await page.keyboard.down('KeyT'); await page.waitForTimeout(500); await page.keyboard.up('KeyT');
  check('settings from pause opens', !(await q(page, () => document.getElementById('settings-overlay').hidden)));
  check('T inside settings did not dash', (await dashes()) === d0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc closed settings and left the pause menu', await q(page, () => document.getElementById('settings-overlay').hidden) && (await q(page, () => window.__chagy.game.phase)) === 'paused', await q(page, () => window.__chagy.game.phase));
  await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 60000 }).catch(() => {}); // resume
  await page.keyboard.down('KeyT'); await page.waitForTimeout(900); await page.keyboard.up('KeyT');
  await page.waitForFunction(() => /DEBT/.test(document.getElementById('tut-text').textContent), null, { timeout: 60000 }).catch(() => {});
  check('dashing advances to debt step', /DEBT/.test(await tut()), await tut());
  // the debt step ends by itself after 8 s of game time; software GL runs game time at ~3% of wall time, so that part is covered by the unit test and Skip is used here
  await jsClick(page, '#tut-skip'); await page.waitForTimeout(300);
  check('skip on the debt step ends the tutorial', await q(page, () => document.getElementById('tutorial').hidden));
  check('tutorialDone saved', (await profile(page)).tutorialDone === true);

  // 7. replay from Settings, then skip
  await page.evaluate(() => window.__chagy.game.pause && 0);
  await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__chagy.game.phase === 'paused', null, { timeout: 60000 }).catch(() => {});
  await jsClick(page, '#btn-settings2'); await page.waitForTimeout(200);
  await jsClick(page, '#set-tutorial'); await page.waitForTimeout(500);
  console.log('phase after replay', await q(page, () => window.__chagy.game.phase));
  if ((await q(page, () => window.__chagy.game.phase)) === 'paused') { await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__chagy.game.phase === 'playing', null, { timeout: 60000 }).catch(() => {}); }
  await page.waitForTimeout(1500);
  check('replay shows the prompt again', !(await q(page, () => document.getElementById('tutorial').hidden)), await tut());
  await jsClick(page, '#tut-skip'); await page.waitForTimeout(300);
  check('skip hides the prompt', await q(page, () => document.getElementById('tutorial').hidden));
  check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 300));

  // 8. offline is checked in verify-offline.cjs (needs ?sw)
  await page.close().catch(() => {});
  ({ page, errs } = await openGame(browser, ctx, { width: 1280, height: 720 }));
  // 9. 1024x640
  await page.setViewportSize({ width: 1024, height: 640 }); await page.waitForTimeout(500);
  await jsClick(page, '#btn-settings'); await page.waitForTimeout(300);
  const fit = await q(page, () => { const o = document.querySelector('#settings-overlay > *'); const r = o.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight, sh: o.scrollHeight, ch: o.clientHeight, w: r.width, iw: innerWidth }; });
  console.log('fit', JSON.stringify(fit));
  check('1024x640: panel inside the window (scrolls if tall)', fit.w <= fit.iw && (fit.bottom <= fit.h + 1 || fit.sh > fit.ch));
  await page.screenshot({ path: `${SHOTS}/settings-1024.png` });
  await browser.close(); srv.close();
  console.log(results.every(Boolean) ? 'ALL PASS' : `FAILED ${results.filter((x) => !x).length}`);
})().catch((e) => { console.error('SCRIPT ERROR', e); srv.close(); process.exit(1); });
