// Stomp reward gate: +light +100 pts per stomp, +1 life on every
// 3rd stomp (cap 5), HUD popup + points counter clear. Real-input
// bot stomps 3 wardens in the boss arena. Self-serving.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.cwd();
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml' };
const srv = http.createServer((req, res) => {
  let f = decodeURIComponent(req.url.split('?')[0]); if (f === '/') f = '/index.html';
  const fp = path.join(root, f);
  fs.readFile(fp, (e, d) => { if (e) { res.writeHead(404); res.end(); }
    else { res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' }); res.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8944, '127.0.0.1', r));
  fs.mkdirSync('artifacts/stomp-reward-20261217', { recursive: true });
  const b = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const pg = await b.newPage({ viewport: { width: 640, height: 360 } });
  pg.on('pageerror', e => errors.push(String(e)));
  await pg.addInitScript(() => { let cbs = [], t = performance.now();
    window.requestAnimationFrame = f => cbs.push(f);
    window.__advance = (ms = 50) => { t += ms; const b = cbs; cbs = []; for (const f of b) f(t); }; });
  await pg.goto('http://127.0.0.1:8944/?level=boss');
  await pg.waitForFunction(() => window.Prismfall, null, { polling: 200 });
  const step = async (n = 1) => { await pg.evaluate((n) => { for (let i=0;i<n;i++) __advance(50); }, n); };
  const snap = () => pg.evaluate(() => { const s = Prismfall.snapshot();
    return { state:s.state, lives:s.lives, fuel:s.fuel, lanternColor:s.lanternColor,
      player:s.player, stomp:s.stomp, walkers:s.walkers }; });
  const proj = (x, y) => pg.evaluate(([x, y]) => Prismfall.project(x, y), [x, y]);
  const toast = () => pg.evaluate(() => document.querySelector('#toast').textContent);
  await step(4); await pg.click('#primary'); await step(6);
  const key = { gold: 'Digit1', teal: 'Digit2', rose: 'Digit3' };
  let s = await snap();
  const livesStart = s.lives;
  console.log('start lives', livesStart, 'stomp', s.stomp, 'fuel', s.fuel.toFixed(1));
  const events = []; let prevCount = 0, prevFuel = s.fuel, maxLives = s.lives, deaths = 0, prevState = s.state;
  for (let i = 0; i < 900 && prevCount < 3; i++) {
    if (i % 50 === 0) { const d = await snap();
      console.log('iter', i, 'count', prevCount, 'state', d.state, 'lives', d.lives,
        'player', d.player.x.toFixed(1), d.player.y.toFixed(1), 'grounded', d.player.grounded,
        'colour', d.lanternColor, 'walkers', d.walkers.map(w=>w.alive?w.color[0]:'x').join('')); }
    s = await snap();
    maxLives = Math.max(maxLives, s.lives);
    if (s.state === 'dead' && prevState === 'playing') deaths++;
    prevState = s.state;
    if (s.stomp.count > prevCount) {
      const t = await toast();
      events.push({ count: s.stomp.count, points: s.stomp.points, lives: s.lives,
        fuelBefore: +prevFuel.toFixed(1), fuelAfter: +s.fuel.toFixed(1), toast: t });
      console.log('stomp event', events[events.length - 1]);
      prevCount = s.stomp.count;
      if (prevCount === 3) await pg.screenshot({ path: 'artifacts/stomp-reward-20261217/01-third-stomp-life.png' });
      if (prevCount >= 3) break;
    }
    prevFuel = s.fuel;
    if (s.state === 'dead') { await pg.keyboard.up('KeyD'); await pg.click('#primary'); await step(6); continue; }
    if (s.state === 'gameover') { await pg.click('#primary'); await step(6); continue; }
    if (s.state !== 'playing') { await step(10); continue; }
    const w = s.walkers.find(w => w.alive && w.x > s.player.x - 1)
           || s.walkers.find(w => w.alive);
    if (!w) break;
    if (s.lanternColor !== w.color && ((!s.player.grounded && s.player.x > w.min - 2.2) || Math.abs(w.x - s.player.x) < 1.2)) await pg.keyboard.press(key[w.color]);
    const p = await proj((w.min + w.max) / 2, w.y); await pg.mouse.move(p.x, p.y);
    const dx = w.x - s.player.x;
    // Cross-colour: stage at the gap edge, wait for the warden to
    // patrol toward us, then jump + switch colour mid-air to stomp.
    const staging = s.player.grounded && s.lanternColor !== w.color;
    const goalX = staging ? w.min - 1.7 : (!s.player.grounded && (Math.abs(dx) < 0.9 || s.lanternColor !== w.color) ? s.player.x : w.x);
    const gdx = goalX - s.player.x;
    await pg.keyboard.up('KeyD'); await pg.keyboard.up('KeyA');
    if (gdx > 0.25) await pg.keyboard.down('KeyD');
    else if (gdx < -0.25) await pg.keyboard.down('KeyA');
    const jumpNow = staging
      ? (Math.abs(gdx) < 0.6 && dx > 1.5 && dx < 2.9 && w.dir < 0)
      : (s.player.grounded && Math.abs(dx) > 0.7 && Math.abs(dx) < 2.6);
    if (jumpNow ||
        (!s.player.grounded && s.player.vy < 0 && Math.abs(dx) < 3.2 && s.player.y < w.y - 0.2 && s.player.y > w.y - 1.6)) {
      if (staging) await pg.keyboard.down('KeyD');
      await pg.keyboard.down('Space'); await step(staging ? 7 : 3); await pg.keyboard.up('Space');
    }
    await step(2);
  }
  await pg.keyboard.up('KeyD'); await pg.keyboard.up('KeyA');
  s = await snap();
  const pointsHud = await pg.evaluate(() => document.querySelector('#points').textContent);
  const bossLabel = await pg.evaluate(() => document.querySelector('#boss-label').textContent);
  console.log('final stomp', s.stomp, 'lives', s.lives, 'deaths', deaths, 'pointsHud', pointsHud);
  console.log('bossLabel', bossLabel);
  const third = events.find(e => e.count === 3);
  const checks = {
    threeStomps: prevCount >= 3,
    points300: s.stomp.points >= 300 && events.every((e, i) => e.points === (i + 1) * 100),
    lightReward: events.length >= 3 && events.every(e => /\+(1[0-5]|[1-9]) LIGHT/.test(e.toast)),
    popupClear: events.every(e => /STOMPED!/.test(e.toast) && /\+100 PTS/.test(e.toast)),
    lifeOnThird: !!third && /\+1 LIFE/.test(third.toast),
    livesNet: !!third && third.lives === livesStart - deaths + 1,
    capRespected: maxLives <= 5 && s.stomp.maxLives === 5,
    hudPoints: /300 PTS/.test(pointsHud),
    hudRule: /3 = \+1 LIFE/.test(bossLabel),
    noErrors: errors.length === 0,
  };
  console.log('checks', checks, 'errors', errors);
  fs.writeFileSync('artifacts/stomp-reward-20261217/gate.json',
    JSON.stringify({ checks, events, livesStart, deaths, maxLives, pointsHud, bossLabel, errors }, null, 2));
  await b.close(); srv.close();
  if (!Object.values(checks).every(Boolean)) process.exit(1);
  console.log('STOMP REWARD GATE PASS');
})().catch(e => { console.error(e); process.exit(1); });
