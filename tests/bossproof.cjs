const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:800,height:450}});const errors=[];pg.on('pageerror',e=>errors.push(String(e)));
await pg.addInitScript(()=>{let c=[],t=performance.now();window.requestAnimationFrame=f=>c.push(f);
 window.__advance=(ms=50)=>{t+=ms;const x=c;c=[];for(const f of x)f(t)}});
await pg.goto('http://127.0.0.1:8940/?level=boss');
await pg.waitForFunction(()=>window.Prismfall,null,{polling:200});
await pg.evaluate(()=>{for(let i=0;i<4;i++)__advance(50)});
await pg.click('#primary');
const aim=async(x,y)=>{const p=await pg.evaluate(([x,y])=>Prismfall.project(x,y),[x,y]);await pg.mouse.move(p.x,p.y)};
// run right in batches, re-aim + jump between batches (few evaluates)
await pg.keyboard.down('KeyD'); let s;
const lv=await pg.evaluate(()=>Prismfall.levelData());
for(let i=0;i<80;i++){ s=await pg.evaluate(()=>Prismfall.snapshot());
 if(s.boss.dead)break; if(s.state==='dead'){await pg.evaluate(()=>{for(let j=0;j<40;j++)__advance(50)});await pg.click('#primary').catch(()=>{});await pg.keyboard.up('KeyD');await pg.keyboard.down('KeyD');continue} if(s.state!=='playing')break;
 const standing=lv.platforms.find(p=>Math.abs(s.player.y-p.y)<.1&&Math.abs(s.player.x-p.x)<p.width/2);
 const ahead=lv.platforms.find(p=>p.x-p.width/2>s.player.x-1);
 const onWeak=standing&&standing.color===s.boss.weak;
 if(onWeak){await pg.keyboard.up('KeyD');await aim(s.boss.x,s.boss.y);}
 else{await pg.keyboard.up('KeyD');await pg.keyboard.down('KeyD');await aim(s.player.x+4,s.player.y+2.6);
   const want=ahead&&ahead.color?ahead.color:s.boss.weak;
   if(s.lanternColor!==want)await pg.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[want]);
   if(s.player.grounded&&ahead&&ahead.x-ahead.width/2>s.player.x+.2&&ahead.x-ahead.width/2<s.player.x+2)await pg.keyboard.down('Space');}
 await pg.evaluate(()=>{for(let j=0;j<10;j++)__advance(50)});
 await pg.keyboard.up('Space');
 if(onWeak&&s.lanternColor!==s.boss.weak)await pg.keyboard.press({gold:'Digit1',teal:'Digit2',rose:'Digit3'}[s.boss.weak]);
 console.log(i,s.state,'x',s.player.x.toFixed(1),'hp',Math.round(s.boss.hp),s.boss.weak,s.lanternColor,'fuel',Math.round(s.fuel));}
s=await pg.evaluate(()=>Prismfall.snapshot());console.log('FINAL',s.state,s.boss,'x',s.player.x,'errors',errors);
await pg.screenshot({path:'artifacts/warden-20261217/04-boss-end.png'});await b.close()})().catch(e=>{console.error(e);process.exit(1)})
