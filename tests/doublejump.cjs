/* Double-jump contract: real keyboard/CDP touch, controlled 120 Hz physics. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
 fs.mkdirSync('artifacts/doublejump',{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],executablePath:process.env.CHROMIUM_PATH||undefined});
 const report=[],errors=[];
 for(const width of [1024,512,390]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:640},hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   let callbacks=[],time=0;performance.now=()=>time;requestAnimationFrame=f=>callbacks.push(f);
   window.__advance=(ms=10)=>{time+=ms;const b=callbacks;callbacks=[];b.forEach(f=>f(time))};
   window.__notes=[];const original=AudioContext.prototype.createOscillator;
   AudioContext.prototype.createOscillator=function(){const o=original.call(this),set=o.frequency.setValueAtTime.bind(o.frequency);o.frequency.setValueAtTime=(n,t)=>{__notes.push(n);return set(n,t)};return o};
  });
  if(process.env.DOUBLEJUMP_NEGATIVE)await page.route('**/game.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('game.js','utf8').replace('player.buffer > 0 && player.airJumpAvailable','false && player.airJumpAvailable')}));
  await page.goto(base);await page.waitForFunction(()=>window.Prismfall);
  const step=async(n=1)=>{for(let i=0;i<n;i++)await page.evaluate(()=>__advance())};
  const snap=()=>page.evaluate(()=>Prismfall.snapshot());
  await step();await page.click('#primary');await step();
  await page.keyboard.down('Space');let first=0;
  for(let i=0;i<39;i++){await step();first=Math.max(first,(await snap()).player.y)}
  await page.keyboard.up('Space');const launch=await snap();
  await page.keyboard.down('Space');await step();let s=await snap();
  assert.equal(s.airJump.count,1);assert.equal(s.player.airJumpAvailable,false);
  assert.ok(s.airJump.flash>.2&&s.airJump.puffs>=2,'lantern flash and two puff rings');
  await page.screenshot({path:`artifacts/doublejump/flash-${width}.png`});
  let second=0;
  for(let i=0;i<35;i++){await step();second=Math.max(second,(await snap()).player.y-launch.player.y)}
  assert.ok(first>1.85&&first<1.94,'first apex '+first);
  assert.ok(second/first>.66&&second/first<.73,'second height ratio '+second/first);
  assert.ok(first+second>3&&first+second<3.25,'combined apex');
  await page.keyboard.up('Space');await page.keyboard.down('Space');await step();s=await snap();
  assert.equal(s.airJump.count,1,'third press cannot boost');assert.ok(s.player.vy<=0,'no third ascent');
  await page.keyboard.up('Space');await step(80);s=await snap();assert.ok(s.player.grounded&&s.player.airJumpAvailable,'landing resets');
  const cdp=await context.newCDPSession(page);
  const rect=await page.locator('#touch-jump').boundingBox();assert.ok(rect);
  const down=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}]});
  const up=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await down();await step(39);await up();await down();await step();s=await snap();
  assert.equal(s.airJump.count,2,'second touch boosts after landing');assert.ok(s.player.vy>7.5);
  await up();await step(5);await down();await step();assert.equal((await snap()).airJump.count,2,'third touch rejected');await up();
  assert.ok(await page.evaluate(()=>__notes.includes(523)&&__notes.includes(784)),'distinct air-jump oscillator notes scheduled');
  // Exhausted air jump: a fresh press just before landing stays buffered,
  // then launches the full ground jump (rather than inventing a third boost).
  for(let i=0;i<120;i++){s=await snap();if(s.player.vy<0&&s.player.y<.35)break;await step()}
  assert.ok(!s.player.grounded&&s.player.vy<0&&s.player.y<.35,JSON.stringify({width,s}));
  await page.keyboard.down('Space');let bounced=false;
  for(let i=0;i<20;i++){await step();s=await snap();if(s.player.vy>8){bounced=true;break}}
  assert.ok(bounced,'exhausted air jump preserves landing buffer');assert.equal(s.airJump.count,2);
  await page.keyboard.up('Space');
  await page.keyboard.press('KeyP');s=await snap();await step(10);assert.deepEqual((await snap()).airJump,s.airJump,'pause freezes feedback');
  console.log('PASS mechanics width',width);
  report.push({width,first,second,ratio:second/first,combined:first+second,keyboard:true,touch:true});await context.close();
 }
 assert.deepEqual(errors,[]);await browser.close();fs.writeFileSync('artifacts/doublejump/mechanics.json',JSON.stringify(report,null,2));console.log('PASS double jump',JSON.stringify(report));
})().catch(e=>{console.error(e);process.exit(1)});
