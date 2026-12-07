/* Optional, safe secrets: real movement, reveal distance, persistence and HUD. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1024,height:640},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(require('./level-fixture.cjs'));
 await page.addInitScript(()=>{let c=[],t=0;performance.now=()=>t;requestAnimationFrame=f=>c.push(f);window.__advance=()=>{t+=50;const b=c;c=[];b.forEach(f=>f(t))}});
 const step=async(n=1)=>{for(let i=0;i<n;i++)await page.evaluate(()=>__advance())};
 const snap=()=>page.evaluate(()=>Prismfall.snapshot());
 const open=async(id)=>{await page.goto('http://127.0.0.1:8000/?level='+id);await page.waitForFunction(()=>window.Prismfall);await step();await page.click('#primary');await step()};
 const levels=fs.readdirSync('levels').filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync('levels/'+f)));
 const hosts=levels.filter(l=>l.fireflies.some(f=>f.hidden));assert.deepEqual(hosts.map(l=>l.world).sort(),['EMBER','SOLENNE','VESPER']);
 for(const id of ['vesper','vesper02','solenne04'])assert.equal(fs.readFileSync('levels/'+id+'.json','utf8'),require('child_process').execFileSync('git',['show','14a9d31:levels/'+id+'.json'],{encoding:'utf8'}));
 let found=0;
 for(const l of hosts){
  const secret=l.fireflies.find(f=>f.hidden),p=l.platforms[0];
  assert.ok(secret.x<p.x-1.8&&secret.x>p.x-p.width/2+.3&&secret.y===p.y+.8&&!p.crumble,'off-route pickup over a safe stone');
  await open(l.id);let s=await snap(),i=l.fireflies.findIndex(f=>f.hidden);
  assert.equal(s.fireflies[i].visible,false,'secret does not shine at spawn');assert.equal(s.fireflies[i].taken,false);
  await page.keyboard.down('KeyA');await step(5);await page.keyboard.up('KeyA');s=await snap();
  assert.equal(s.fireflies[i].visible,true,'nearby lantern reveals it');assert.equal(s.fireflies[i].taken,false,'reveal precedes pickup');
  await page.keyboard.down('KeyA');await step(4);await page.keyboard.up('KeyA');s=await snap();
  assert.ok(s.fireflies[i].taken,'real movement collects the secret');assert.equal(s.player.grounded,true);assert.equal(s.lives,3);assert.equal(s.collected,0,'ordinary charts and fuel remain independent');
  assert.equal(s.profile.secrets.length,++found);assert.equal(await page.locator('#secrets').textContent(),'Secrets '+found+'/3');
  await page.reload();await page.waitForFunction(()=>window.Prismfall);await step();assert.equal((await snap()).profile.secrets.length,found,'reload keeps discoveries');
  await page.click('#primary');await step();
  await page.keyboard.down('KeyA');await step(9);await page.keyboard.up('KeyA');assert.equal((await snap()).profile.secrets.length,found,'replay cannot double count');
 }
 fs.mkdirSync('../polish-2e-checks',{recursive:true});
 for(const [width,height] of [[390,844],[512,320],[1024,640]]){
  await page.setViewportSize({width,height});await open('vesper-01');await step(20);
  const boxes=await page.locator('.fuel-block,.pickup-counts,#lives,#pause-button').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));
  for(const b of boxes)assert.ok(b.x>=0&&b.right<=width&&b.y>=0&&b.bottom<=height);
  for(let i=1;i<boxes.length;i++)assert.ok(boxes[i-1].right<=boxes[i].x,'HUD columns do not overlap');
  await page.screenshot({path:'../polish-2e-checks/secrets-hud-'+width+'.png'});
 }
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS three safe secrets: near-only reveal, real-input pickup, HUD, reload and replay persistence; protected levels unchanged');
})().catch(e=>{console.error(e);process.exit(1)});
