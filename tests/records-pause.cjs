/* 2d-3: saved records and real pause/resume input. Only network travel/par fixtures change. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const evidence='../polish-2e-checks';
(async()=>{
 fs.mkdirSync(evidence,{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const errors=[];
 for(const touch of [false,true]){
  const context=await browser.newContext({viewport:{width:1024,height:640},hasTouch:touch,serviceWorkers:'block'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{let callbacks=[],time=0;performance.now=()=>time;requestAnimationFrame=f=>callbacks.push(f);window.__advance=()=>{time+=50;const batch=callbacks;callbacks=[];batch.forEach(f=>f(time))}});
  await page.route('**/levels/bundle.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('levels/bundle.js','utf8')+';LANTERN_LEVELS[0].goal.x=LANTERN_LEVELS[0].spawn.x+2;LANTERN_LEVELS[0].goal.y=LANTERN_LEVELS[0].spawn.y;LANTERN_LEVELS[0].par=2;'}));
  if(process.env.RECORDS_NEGATIVE)await page.route('**/game.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('game.js','utf8').replace("+'</span>'+time+", "+'</span>'+''+")}));
  const step=async(n=1)=>{for(let i=0;i<n;i++)await page.evaluate(()=>__advance())};
  const snap=()=>page.evaluate(()=>Prismfall.snapshot());
  const load=async()=>{await page.goto('http://127.0.0.1:8000/');await page.waitForFunction(()=>window.Prismfall);await step()};
  const select=async()=>page.click((await snap()).state==='complete'?'#secondary':'#select-open');
  const first=page.locator('[data-level="vesper-01"]');
  const win=async(wait)=>{
   await page.click('#primary');await step(wait);await page.keyboard.down('KeyD');await step(7);await page.keyboard.up('KeyD');
   assert.equal((await snap()).state,'complete','real movement reaches fixture goal');
   return (await snap()).profile.bestLevels['vesper-01'];
  };
  await load();await select();
  assert.equal(await page.locator('[data-level]').count(),24);
  assert.equal(await page.locator('.level-best,.level-choice .medal').count(),0,'unplayed levels have no record');
  await page.click('[data-back]');
  const bronze=await win(50);assert.equal(bronze.medal,'bronze');await select();
  assert.match(await first.locator('.level-best').innerText(),/BEST 00:02/);
  assert.equal(await first.locator('.medal.bronze').count(),1);
  await load();const gold=await win(1);assert.equal(gold.medal,'gold');assert.ok(gold.bestTime<bronze.bestTime);await select();
  assert.equal(await first.locator('.level-best').innerText(),'BEST 00:00');
  assert.equal(await first.locator('.medal.gold').count(),1,'faster win refreshes saved medal');
  await load();await win(65);await select();
  assert.equal(await first.locator('.level-best').innerText(),'BEST 00:00','slower replay keeps best time');
  assert.equal(await first.locator('.medal.gold').count(),1,'slower replay keeps best medal');
  await load();await select();assert.equal(await first.locator('.medal.gold').count(),1,'record survives reload');
  assert.equal(await page.locator('[data-level="vesper02"] .level-best').count(),0,'unplayed unlocked level remains empty');
  // Stress the existing 24-card grid with records of every medal and a no-medal finish.
  await page.evaluate(()=>{
   const p=JSON.parse(localStorage.getItem('lanternfall-profile'));
   p.unlocked=LANTERN_LEVELS.map(l=>l.id);
   p.bestLevels=Object.fromEntries(LANTERN_LEVELS.map((l,i)=>[l.id,{bestTime:62+i,medal:['gold','silver','bronze',null][i%4]}]));
   localStorage.setItem('lanternfall-profile',JSON.stringify(p));
  });
  await load();await select();
  for(const [width,height] of [[390,844],[512,320],[1024,640]]){
   await page.setViewportSize({width,height});await step();
   const fits=await page.locator('.level-choice').evaluateAll(cards=>cards.every(card=>{
    const box=card.getBoundingClientRect();
    return box.left>=0&&box.right<=innerWidth&&card.scrollWidth<=card.clientWidth&&
     [...card.children].every(child=>{const b=child.getBoundingClientRect();return b.left>=box.left&&b.right<=box.right&&b.bottom<=box.bottom});
   }));assert.ok(fits,'all record labels fit at '+width);
   await page.screenshot({path:`${evidence}/records-${touch?'touch':'keys'}-${width}.png`});
  }
  await load();await page.click('#primary');await step(3);
  await page.keyboard.down('KeyA');await step(1);
  if(touch)await page.click('#pause-button');else await page.keyboard.press('KeyP');
  const frozen=await snap();assert.equal(frozen.state,'paused');
  const text=await page.locator('#pause-controls').innerText();
  for(const label of ['Move','Jump / double jump','Aim light','Switch colour','Mute','Pause / resume'])assert.ok(text.includes(label));
  assert.ok(text.includes(touch?'COLOUR button':'Q or 1 / 2 / 3'));
  await step(30);const after=await snap();
  for(const field of ['elapsed','fuel','player','lanternColor','hazards','fireflies'])assert.deepEqual(after[field],frozen[field],field+' frozen in pause');
  await page.click('#mute-button');assert.equal((await snap()).audio.muted,true);await page.click('#mute-button');
  for(const [width,height] of [[390,844],[512,320],[1024,640]]){
   await page.setViewportSize({width,height});await step();
   const layout=await page.locator('#pause-controls').evaluate(el=>{
    const b=el.getBoundingClientRect(),resume=document.querySelector('#primary').getBoundingClientRect();
    return b.left>=0&&b.right<=innerWidth&&resume.top>=b.bottom&&[...el.querySelectorAll('dt')].every(dt=>dt.getBoundingClientRect().right<=dt.nextElementSibling.getBoundingClientRect().left);
   });assert.ok(layout,'pause list fits and clears resume at '+width);
   await page.screenshot({path:`${evidence}/pause-${touch?'touch':'keys'}-${width}.png`});
  }
  if(touch)await page.click('#primary');else await page.keyboard.press('Escape');
  assert.equal((await snap()).state,'playing');assert.equal(await page.locator('#pause-controls').count(),0);
  // The move key held before pause must be cleared, rather than walking on resume.
  await step(10); // Existing movement inertia settles after the held key is cleared.
  const x=(await snap()).player.x;await step(5);assert.equal((await snap()).player.x,x);
  assert.ok((await snap()).elapsed>frozen.elapsed);assert.ok((await snap()).fuel<frozen.fuel);
  await page.keyboard.up('KeyA');await page.keyboard.down('KeyD');await step(1);await page.keyboard.up('KeyD');assert.ok((await snap()).player.x>x,'fresh input works after resume');
  await context.close();
 }
 assert.deepEqual(errors,[]);await browser.close();
 console.log('PASS: empty/unplayed records, bronze→gold refresh, slower replay, reload, 24-card layout, keyboard/touch pause controls, frozen state, mute, clean resume at 390/512/1024');
})().catch(e=>{console.error(e);process.exit(1)});
