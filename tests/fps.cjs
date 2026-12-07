// Optional QA dependency: Playwright. Controlled rAF, real keys, file:// offline.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const base = process.argv[2] || 'http://127.0.0.1:8000';
(async () => {
  fs.mkdirSync('artifacts', { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
  });
  const errors = [], remote = [];
  async function makePage(width, height, touch = false, offline = false) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, offline });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(base).origin) remote.push(r.url());
    });
    await page.addInitScript(require('./level-fixture.cjs'));
    await page.addInitScript(() => {
      let callbacks = [], time = performance.now();
      window.requestAnimationFrame = fn => callbacks.push(fn);
      window.__advance = (ms = 1000 / 60) => {
        time += ms;
        const batch = callbacks; callbacks = [];
        batch.forEach(fn => fn(time));
      };
      window.__meterWrites = 0;
      addEventListener('DOMContentLoaded', () => {
        new MutationObserver(records => {
          window.__meterWrites += records.length;
          window.__meterRender = Prismfall.snapshot().render;
        })
          .observe(document.getElementById('fps-meter'), { childList: true, characterData: true, subtree: true });
      });
    });
    return page;
  }
  async function step(page, n = 1, ms = 1000 / 60) {
    for (let i = 0; i < n; i++) await page.evaluate(ms => __advance(ms), ms);
  }
  async function open(page, url = base, on = true) {
    const target = new URL(url);
    if (on) target.searchParams.set('fps', '1');
    await page.goto(target.href);
    await page.waitForFunction(() => window.Prismfall);
    await step(page, 2);
  }
  async function read(page) {
    const result = await page.evaluate(() => ({
      text: document.getElementById('fps-meter').textContent,
      render: window.__meterRender,
      nodes: document.getElementById('fps-meter').childNodes.length,
    }));
    const values = /^FPS (\d+) \(med\) · p95 ([\d.]+)ms · (\d+) calls · ([\d,]+) tris$/.exec(result.text);
    assert.ok(values, result.text);
    assert.equal(result.nodes, 1, 'single text node');
    assert.equal(+values[3], result.render.calls, 'calls from the displayed frame');
    assert.equal(+values[4].replaceAll(',', ''), result.render.triangles, 'triangles from the displayed frame');
    return { fps: +values[1], p95: +values[2], text: result.text };
  }
  async function clearOfControls(page) {
    const layout = await page.evaluate(() => {
      const meter = document.getElementById('fps-meter'), r = meter.getBoundingClientRect();
      const overlaps = [...document.querySelectorAll('#hud, #pause-button, #mute-button, #touch-controls, #touch-controls button, #play-footer, .screen button, .screen-bottom')]
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
        .filter(el => { const b = el.getBoundingClientRect(); return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; })
        .map(el => el.id || el.className);
      return { overlaps, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
        pointerEvents: getComputedStyle(meter).pointerEvents };
    });
    assert.deepEqual(layout.overlaps, [], 'meter must clear visible UI');
    assert.equal(layout.inside, true);
    assert.equal(layout.pointerEvents, 'none');
  }
  const page = await makePage(1024, 640);
  await open(page, base, false);
  assert.equal(await page.locator('#fps-meter').isVisible(), false);
  await page.keyboard.press('F3');
  await step(page, 2);
  assert.equal(await page.locator('#fps-meter').isVisible(), true);
  assert.equal((await read(page)).fps, 60);
  await page.keyboard.press('F3');
  assert.equal(await page.locator('#fps-meter').isVisible(), false);
  await open(page);
  await step(page, 120);
  assert.equal((await read(page)).fps, 60);
  const before = await page.evaluate(() => __meterWrites);
  await step(page, 20, 10); // 200 ms cannot contain more than one 500 ms update.
  assert.ok((await page.evaluate(() => __meterWrites)) - before <= 1);
  await step(page, 150, 100); // Raw 100ms, not the simulation's 50ms cap; old samples expire.
  assert.deepEqual({ fps: (await read(page)).fps, p95: (await read(page)).p95 }, { fps: 10, p95: 100 });
  // Controlled outliers verify nearest-rank p95 and a robust median.
  await page.keyboard.press('F3'); await page.keyboard.press('F3');
  await step(page, 1);
  await step(page, 110, 20);
  await step(page, 10, 100);
  assert.equal((await read(page)).fps, 50);
  assert.equal((await read(page)).p95, 100);
  await page.click('#primary'); await step(page, 32);
  assert.equal(await page.evaluate(() => Prismfall.snapshot().state), 'playing');
  await read(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('F3');
  assert.equal(await page.locator('#fps-meter').isVisible(), false);
  await page.keyboard.press('F3'); await step(page, 2);
  assert.equal(await page.locator('#fps-meter').isVisible(), true);
  await page.close();
  for (const [width, height] of [[1024, 640], [512, 320], [390, 844]]) {
    for (const touch of [false, true]) {
      const p = await makePage(width, height, touch);
      await open(p);
      await read(p); await clearOfControls(p);
      const suffix = `${width}-${touch ? 'touch' : 'desktop'}`;
      await p.screenshot({ path: `artifacts/4c-fps-title-on-${suffix}.png` });
      await p.keyboard.press('F3');
      await p.screenshot({ path: `artifacts/4c-fps-title-off-${suffix}.png` });
      await p.click('#primary');
      await p.keyboard.press('F3'); await step(p, 32);
      assert.equal(await p.evaluate(() => Prismfall.snapshot().state), 'playing');
      await clearOfControls(p); await read(p);
      await p.screenshot({ path: `artifacts/4c-fps-play-on-${suffix}.png` });
      await p.keyboard.press('F3');
      await p.screenshot({ path: `artifacts/4c-fps-play-off-${suffix}.png` });
      await p.close();
    }
  }
  const offline = await makePage(390, 844, true, true);
  await open(offline, pathToFileURL(resolve('index.html')).href);
  await read(offline); await clearOfControls(offline);
  await offline.click('#primary'); await step(offline, 32);
  await read(offline);
  await offline.close();
  assert.deepEqual(errors, []); assert.deepEqual(remote, []);
  await browser.close();
  console.log('PASS: FPS URL/default/F3, title/play/pause, rolling median/p95, raw intervals, throttled single text node, same-frame render counts, desktop/touch layout at 390/512/1024, offline file://');
})().catch(e => { console.error(e); process.exit(1); });
