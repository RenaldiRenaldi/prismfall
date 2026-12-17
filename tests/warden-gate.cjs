const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.cwd(),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv={close(){}};
(async()=>{
const b=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:1280,height:720}});const errors=[];pg.on('pageerror',e=>errors.push(String(e)));
await pg.addInitScript(()=>{let cbs=[],t=performance.now();window.requestAnimationFrame=f=>cbs.push(f);
 window.__advance=(ms=50)=>{t+=ms;const b=cbs;cbs=[];for(const f of b)f(t)}});
const step=async(n=1)=>{for(let i=0;i<n;i++)await pg.evaluate(()=>__advance(50))};
const snap=()=>pg.evaluate(()=>Prismfall.snapshot());
const aim=async(x,y)=>{const p=await pg.evaluate(([x,y])=>Prismfall.project(x,y),[x,y]);await pg.mouse.move(p.x,p.y)};
await pg.goto('http://127.0.0.1:8940/?level=boss');await pg.waitForFunction(()=>window.Prismfall,null,{polling:200});await step(4);
await pg.screenshot({path:'artifacts/warden-20261217/01-boss-title.png'});
await pg.click('#primary');await step(4);let s=await snap();console.log('boss start',s.state,s.mode,s.boss);
await pg.screenshot({path:'artifacts/warden-20261217/02-boss-fight.png'});
const key={gold:'Digit1',teal:'Digit2',rose:'Digit3'};let minHp=100;
const lv=await pg.evaluate(()=>Prismfall.levelData());
for(let i=0;i<160;i++){s=await snap();minHp=Math.min(minHp,s.boss.hp);
 if(s.boss.dead||s.state==='complete')break;
 if(s.state!=='playing'){await step(40);const st=await snap();if(st.state==='dead')await pg.click('#primary').catch(()=>{});await step(2);continue}
 const ahead=lv.platforms.find(p=>p.x+p.width/2>s.player.x+1.2);
 const dist=Math.hypot(s.boss.x-s.player.x,s.boss.y-s.player.y);
 const want=dist<10?s.boss.weak:(ahead&&ahead.color?ahead.color:s.lanternColor);
 if(want!==s.lanternColor)await pg.keyboard.press(key[want]);
 await aim(s.player.x+(s.boss.x-s.player.x)*.5,s.player.y+2.4);
 await pg.keyboard.down('KeyD');
 if(ahead&&ahead.x-ahead.width/2>s.player.x-.2&&ahead.x-ahead.width/2<s.player.x+2.6&&(s.player.grounded||s.player.vy<-1)){await pg.keyboard.down('Space');await step(3);await pg.keyboard.up('Space')}
 if(i===200)await pg.screenshot({path:'artifacts/warden-20261217/03-boss-mid.png'});
 await step(6);}
s=await snap();console.log('boss end',s.state,s.boss,'minHp',minHp,'x',s.player.x.toFixed(1),'fuel',Math.round(s.fuel),'lives',s.lives);
await pg.screenshot({path:'artifacts/warden-20261217/04-boss-end.png'});
await pg.goto('http://127.0.0.1:8940/?level=trial');await pg.waitForFunction(()=>window.Prismfall,null,{polling:200});await step(4);
await pg.click('#primary');await pg.keyboard.down('KeyD');await step(60);await pg.keyboard.up('KeyD');
s=await snap();console.log('trial',s.state,s.mode,s.boss,'x',s.player.x.toFixed(1));
await pg.screenshot({path:'artifacts/warden-20261217/05-trial.png'});
await pg.goto('http://127.0.0.1:8940/?level=vesper-01');await pg.waitForFunction(()=>window.Prismfall,null,{polling:200});await step(4);
await pg.screenshot({path:'artifacts/warden-20261217/06-title.png'});
console.log('errors',errors);
fs.writeFileSync('artifacts/warden-20261217/gate.json',JSON.stringify({minHp,bossDead:s.boss.dead,errors},null,2));
await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1)});
