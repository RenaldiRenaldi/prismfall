const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:1280,height:720}});const errors=[];pg.on('pageerror',e=>errors.push(String(e)));
await pg.addInitScript(()=>{let c=[],t=performance.now();window.requestAnimationFrame=f=>c.push(f);
 window.__advance=(ms=50)=>{t+=ms;const x=c;c=[];for(const f of x)f(t)}});
const adv=n=>pg.evaluate(n=>{for(let i=0;i<n;i++)__advance(50)},n);
await pg.goto('http://127.0.0.1:8940/?level=trial');
await pg.waitForFunction(()=>window.Prismfall,null,{polling:200});await adv(4);
await pg.click('#primary');await pg.keyboard.down('KeyD');await adv(50);
let s=await pg.evaluate(()=>Prismfall.snapshot());console.log('trial',s.state,s.mode,'x',s.player.x.toFixed(1),'bossX',s.boss.x.toFixed(1));
await pg.screenshot({path:'artifacts/warden-20261217/05-trial.png'});
await pg.goto('http://127.0.0.1:8940/?level=vesper-01');
await pg.waitForFunction(()=>window.Prismfall,null,{polling:200});await adv(4);
await pg.screenshot({path:'artifacts/warden-20261217/06-title.png'});
console.log('errors',errors);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
