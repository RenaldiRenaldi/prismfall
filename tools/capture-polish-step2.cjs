/* Review captures using real input and the suites' controlled RAF clock. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1024,height:640},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{let c=[],t=performance.now();window.requestAnimationFrame=f=>c.push(f);window.__advance=()=>{t+=50;const b=c;c=[];b.forEach(f=>f(t))}});
 const step=async(n=1)=>{for(let i=0;i<n;i++)await page.evaluate(()=>__advance())};
 const open=async(id)=>{await page.goto('http://127.0.0.1:8000/?level='+id);await page.waitForFunction(()=>window.Prismfall);await step(2)};
 const shot=async(name)=>page.screenshot({path:'artifacts/'+name+'.png'});
 for(const [width,height] of [[390,844],[512,640],[1024,640]]){
  await page.setViewportSize({width,height});await open('vesper-01');
  for(const selector of ['.prismatic-title','.keeper-name','#instructions'])assert.ok(await page.locator(selector).isVisible());
  assert.equal(await page.locator('.colour-dots i').count(),3);
  assert.match(await page.locator('#instructions').innerText(),/Q\nSWITCH COLOUR/);
  await shot('polish-2-title-'+width);
  await page.locator('#primary').focus();await page.keyboard.press('Enter');await step();assert.equal(await page.evaluate(()=>Prismfall.snapshot().state),'playing');
 }
 for(const id of ['vesper-01','vesper02']){
  await page.setViewportSize({width:1024,height:640});await open(id);await page.locator('#primary').focus();await page.keyboard.press('Enter');await step(2);
  await shot('polish-2-'+id+'-play-1024');
  await page.setViewportSize({width:390,height:844});await step(2);await page.keyboard.press('KeyP');await step();
  assert.equal(await page.evaluate(()=>Prismfall.snapshot().state),'paused');
  console.log(id,await page.evaluate(()=>({sign:Prismfall.project(5.4,5),kicker:document.querySelector('#screen-kicker').getBoundingClientRect().toJSON()})));
  await shot('polish-2-'+id+'-pause-390');
 }
 await page.setViewportSize({width:1024,height:640});await open('vesper08');await page.locator('#primary').focus();await page.keyboard.press('Enter');await step(2);await shot('polish-2-vesper08-teaser');
 await open('solenne05');await page.locator('#primary').focus();await page.keyboard.press('Enter');await step(2);
 // Reach the fork by the same input path as the campaign suites.
 await page.keyboard.down('KeyD');
 for(let frame=0;frame<45;frame++){
  const s=await page.evaluate(()=>Prismfall.snapshot());
  const p=await page.evaluate(s=>Prismfall.project(s.player.x+5,s.player.y+.1),s);await page.mouse.move(p.x,p.y);
  if(s.player.x>2.4&&s.player.grounded)await page.keyboard.down('Space');
  if(s.player.x>4.1){await page.keyboard.up('KeyD');await page.keyboard.up('Space');break;}
  await step();
 }
 await step(8);await shot('hero-prismatic');
 assert.deepEqual(errors,[]);await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
