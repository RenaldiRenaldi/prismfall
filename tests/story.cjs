/* Keeper logs through real completion/shop controls. Network goal fixture only shortens travel. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1024,height:640},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(require('./level-fixture.cjs'));
 await page.addInitScript(()=>{let c=[],t=0;performance.now=()=>t;requestAnimationFrame=f=>c.push(f);window.__advance=()=>{t+=50;const b=c;c=[];b.forEach(f=>f(t))}});
 await page.route('**/levels/bundle.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('levels/bundle.js','utf8')+';window.LANTERN_LEVELS.forEach(l=>{l.goal.x=l.spawn.x+2;l.goal.y=l.spawn.y;});'}));
 if(process.env.STORY_NEGATIVE)await page.route('**/game.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('game.js','utf8').replace('I carried VESPER’s gold through the drowned shore.','Old caption.')}));
 const step=async(n=1)=>{for(let i=0;i<n;i++)await page.evaluate(()=>__advance())};
 fs.mkdirSync('../polish-2e-checks',{recursive:true});
 for(const [id,world,color] of [['vesper08','VESPER','gold'],['ember08','EMBER','teal'],['solenne08','SOLENNE','rose']]){
  await page.goto('http://127.0.0.1:8000/?level='+id);await page.waitForFunction(()=>window.Prismfall);await step();
  assert.doesNotMatch(await page.locator('#screen-description').innerText(),/I carried|In EMBER|SOLENNE gave/,'story absent from title');
  await page.click('#primary');await step();await page.keyboard.down('KeyD');await step(7);await page.keyboard.up('KeyD');
  assert.equal(await page.evaluate(()=>Prismfall.snapshot().state),'complete');
  assert.doesNotMatch(await page.locator('#screen-description').innerText(),/I carried|In EMBER|SOLENNE gave/,'story absent from result');
  await page.click(id==='solenne08'?'#next-level':'#upgrade-shop');
  assert.equal(await page.locator('#screen-kicker').innerText(),'REY · KEEPER’S LOG');
  const caption=await page.locator('#screen-description').innerText();
  assert.ok(caption.includes(world)&&caption.includes(color));assert.doesNotMatch(caption,/Wick/i);
  if(world==='VESPER')assert.match(caption,/I carried VESPER’s gold through the drowned shore/);
  if(world==='EMBER')assert.match(caption,/teal answered the gold/);
  if(world==='SOLENNE')assert.match(caption,/Gold, teal and rose now burn together/);
  assert.equal(await page.locator('.upgrade-shop').count(),1,'same existing shop');
  for(const [width,height] of [[390,844],[512,320],[1024,640]]){
   await page.setViewportSize({width,height});await step();
   const box=await page.locator('#screen-description').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height<=height,'caption fits');
   const cards=await page.locator('.upgrade-shop').boundingBox();assert.ok(cards.y>=box.y+box.height,'caption clears shop');
   await page.screenshot({path:'../polish-2e-checks/story-'+world.toLowerCase()+'-'+width+'.png'});
  }
  if(id!=='solenne08'){
   await Promise.all([page.waitForURL(new RegExp(id==='vesper08'?'ember01':'solenne01')),page.click('#next-world')]);
   await page.waitForTimeout(120);await step();assert.equal(await page.evaluate(()=>Prismfall.snapshot().state),'playing','existing button enters next world directly');
  }else{await page.click('#next-world');assert.equal(await page.locator('#select-open').isVisible(),true)}
 }
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS three keeper logs in existing shop only, world/color lore, direct continuation, 390/512/1024 caption layout');
})().catch(e=>{console.error(e);process.exit(1)});
