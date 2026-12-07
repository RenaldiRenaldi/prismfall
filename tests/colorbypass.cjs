/* Deliberately omit each link of the authored three-colour chain. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8000';
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],executablePath:process.env.CHROMIUM_PATH||undefined});
 const context=await browser.newContext({viewport:{width:1024,height:640},serviceWorkers:'block'}),page=await context.newPage(),report=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(require('./level-fixture.cjs'));
 await page.addInitScript(()=>{let q=[],t=0;performance.now=()=>t;requestAnimationFrame=f=>q.push(f);window.__advance=()=>{t+=50;const b=q;q=[];b.forEach(f=>f(t))}});
 const step=()=>page.evaluate(()=>__advance()),snap=()=>page.evaluate(()=>Prismfall.snapshot());
 for(const skip of [2,3,4]){
  await page.goto(base+'?level=solenne05');await page.waitForFunction(()=>window.Prismfall);await step();await page.click('#primary');await step();
  const data=await page.evaluate(()=>Prismfall.levelData()),omitted=data.platforms[skip],route=data.platforms.filter((p,i)=>p.route!=='lower'&&i!==skip);
  let current=0,jumping=false,switched=false,boost=false,result=null;
  await page.keyboard.down('KeyD');
  for(let i=0;i<1000;i++){
   const s=await snap();if(s.state!=='playing'){result=s.state;break}
   const p=route[current],next=route[Math.min(current+1,route.length-1)];
   const point=await page.evaluate(s=>Prismfall.project(s.player.x+5,s.player.y+.1),s);await page.mouse.move(point.x,point.y);
   const required=next.color||data.fireflies.find(f=>Math.abs(f.x-next.x)<.2)?.color;
   if(jumping&&!switched&&required&&s.lanternColor!==required&&s.player.y>p.y+.55&&s.switchCooldown<=0){await page.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[required]);switched=true}
   if(!jumping&&s.player.grounded&&s.player.x>p.x+p.width/2-.35){await page.keyboard.down('Space');jumping=true;switched=false;boost=false}
   if(jumping&&!boost&&!s.player.grounded&&s.player.airJumpAvailable&&s.player.vy<1&&s.player.vy> -2&&(next.y-p.y>1.8||next.x-p.x>6)){await page.keyboard.up('Space');await page.keyboard.down('Space');boost=true}
   if(jumping&&s.player.x>next.x-.45)await page.keyboard.up('KeyD');
   if(jumping&&s.player.grounded&&s.player.x>p.x+p.width/2+.1){
    if(Math.abs(s.player.y-omitted.y)<.01&&Math.abs(s.player.x-omitted.x)<omitted.width/2+.22){result='required-landing';break}
    assert.ok(Math.abs(s.player.y-next.y)<.01,'probe landing must be real');current++;jumping=false;await page.keyboard.up('Space');await page.keyboard.down('KeyD');
   }
   await step();
  }
  await page.keyboard.up('Space');await page.keyboard.up('KeyD');
  report.push({id:data.id,skip,color:omitted.color,result});fs.mkdirSync('artifacts/tallstones',{recursive:true});fs.writeFileSync('artifacts/tallstones/color-bypass.json',JSON.stringify(report,null,2));
  assert.ok(result==='dead'||result==='required-landing','SOLENNE 05 colour '+omitted.color+' bypass '+result);console.log('PASS chain bypass blocked',report.at(-1));
 }
 assert.deepEqual(errors,[]);await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
