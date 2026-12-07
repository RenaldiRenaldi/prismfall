/* 2e: same simulation clock as medals; real inputs, network-only short-win fixture. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const evidence='../polish-2e-checks';fs.mkdirSync(evidence,{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const errors=[];
 for(const touch of [false,true]){
  const context=await browser.newContext({viewport:{width:1024,height:640},hasTouch:touch,serviceWorkers:'block'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{let queue=[],now=0;performance.now=()=>now;requestAnimationFrame=f=>queue.push(f);window.__advance=(ms=50)=>{now+=ms;const batch=queue;queue=[];batch.forEach(f=>f(now))}});
  if(process.env.TIMER_NEGATIVE)await page.route('**/game.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('game.js','utf8').replace('formatTime(tenths / 10) + "." + tenths % 10','"00:00.0"')}));
  const step=async(n=1,ms=50)=>page.evaluate(([n,ms])=>{for(let i=0;i<n;i++)__advance(ms)},[n,ms]);
  const snap=()=>page.evaluate(()=>Prismfall.snapshot());
  const clock=()=>page.locator('#clock').textContent({timeout:5000});
  const check=async()=>{const s=await snap(),t=Math.floor((s.elapsed+1e-7)*10);assert.equal(await clock(),`${String(Math.floor(t/600)).padStart(2,'0')}:${String(Math.floor(t/10)%60).padStart(2,'0')}.${t%10}`);return s};
  const load=async()=>{await page.goto('http://127.0.0.1:8000/');await page.waitForFunction(()=>window.Prismfall);await step();await page.click('#primary');await step()};
  await load();await step(240,1000/120);
  const timed=await check();assert.ok(Math.abs(timed.elapsed-2.05)<.009,JSON.stringify(timed.elapsed));
  await page.keyboard.press('KeyP');const paused=await check();await step(60);assert.equal((await check()).elapsed,paused.elapsed);
  await page.keyboard.press('KeyP');await step(20);assert.ok((await check()).elapsed>paused.elapsed+.99);
  // Long safe idle with fuel fixture only: validates minute rollover and tabular width.
  await page.route('**/levels/bundle.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('levels/bundle.js','utf8')+';LANTERN_LEVELS[0].fuel.drain=0;'}));
  await load();await step(1202);assert.equal(await clock(),'01:00.1');
  for(const [width,height] of [[390,844],[512,320],[1024,640]]){
   await page.setViewportSize({width,height});await step();await check();
   const result=await page.evaluate(()=>{
    const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
    const ids=['#clock','#lantern-color','#fuel-number','#fuel-label','#flies','#secrets','#lives','#pause-button','#mute-button'];
    const boxes=Object.fromEntries(ids.map(id=>[id,box(document.querySelector(id))]));
    const overlaps=[];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const a=boxes[ids[i]],b=boxes[ids[j]];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5)overlaps.push([ids[i],ids[j]])}
    return {boxes,overlaps,hud:box(document.querySelector('#hud')),fuel:box(document.querySelector('.fuel-block')),row:box(document.querySelector('.fuel-readouts')),viewport:innerWidth};
   });
   assert.deepEqual(result.overlaps,[],'HUD controls remain separate '+width);
   for(const b of Object.values(result.boxes))assert.ok(b.left>=0&&b.right<=width+.5,'HUD fits '+width);
   assert.ok(result.boxes['#clock'].bottom<=result.row.bottom+.5,'timer stays on colour row');
   assert.ok(result.hud.height<90,'no HUD stacking '+width);
   fs.writeFileSync(`${evidence}/timer-${touch?'touch':'keys'}-${width}.json`,JSON.stringify(result,null,2));
   await page.screenshot({path:`${evidence}/timer-${touch?'touch':'keys'}-${width}.png`});
  }
  // Deliberate fall, terminal freeze and retry reset using actual keys/aim.
  await page.setViewportSize({width:1024,height:640});await page.mouse.move(0,0);await page.keyboard.down('KeyD');
  for(let i=0;i<160&&(await snap()).state==='playing';i++)await step();
  await page.keyboard.up('KeyD');const dead=await check();assert.equal(dead.state,'dead');await step(30);assert.equal((await check()).elapsed,dead.elapsed);
  await page.click('#primary');await step();assert.ok((await check()).elapsed<.051,'retry resets timer');
  // Exercise game-over as well, retaining normal life count.
  for(let life=0;life<2;life++){
   await page.mouse.move(0,0);await page.keyboard.down('KeyD');for(let i=0;i<160&&(await snap()).state==='playing';i++)await step();await page.keyboard.up('KeyD');
   const lost=await check();assert.equal(lost.state,life===1?'gameover':'dead');await step(20);assert.equal((await check()).elapsed,lost.elapsed);if(life===0){await page.click('#primary');await step()}
  }
  await page.unroute('**/levels/bundle.js');
  await page.route('**/levels/bundle.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('levels/bundle.js','utf8')+';LANTERN_LEVELS[0].goal.x=LANTERN_LEVELS[0].spawn.x+2;LANTERN_LEVELS[0].goal.y=LANTERN_LEVELS[0].spawn.y;'}));
  await load();await page.keyboard.down('KeyD');await step(10);await page.keyboard.up('KeyD');
  const won=await check();assert.equal(won.state,'complete');assert.equal(won.profile.bestLevels[won.level].bestTime,won.elapsed,'timer shares recorded medal time');
  await step(40);assert.equal((await check()).elapsed,won.elapsed);
  await page.click('#next-level');await step();const next=await check();assert.notEqual(next.level,won.level);assert.ok(next.elapsed<.051,'next level starts fresh');
  await context.close();
 }
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS hud-timer: accuracy, minute rollover, pause/resume, win/dead/gameover freeze, retry/next reset; keyboard + touch at 390/512/1024');
})().catch(e=>{console.error(e);process.exit(1)});
