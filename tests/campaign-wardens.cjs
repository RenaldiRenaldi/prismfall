// Campaign wardens + HUD declutter + colour-in-minute-one gate.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const assert = require('node:assert/strict');
const root = process.cwd();
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png' };
const srv = http.createServer((req,res)=>{ let f=decodeURIComponent(req.url.split('?')[0]); if(f==='/')f='/index.html';
  fs.readFile(path.join(root,f),(e,d)=>{ if(e){res.writeHead(404);res.end();} else {res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(d);} }); });
(async()=>{
  await new Promise(r=>srv.listen(8945,'127.0.0.1',r));
  fs.mkdirSync('artifacts/campaign-20261217',{recursive:true});
  const b=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
  const errors=[];
  async function open(id){
    const pg=await b.newPage({viewport:{width:1280,height:720}});
    pg.on('pageerror',e=>errors.push(id+': '+e));
    await pg.addInitScript(require('./level-fixture.cjs'));
    await pg.addInitScript(()=>{let c=[],t=performance.now();window.requestAnimationFrame=f=>c.push(f);
      window.__advance=(ms=50)=>{t+=ms;const x=c;c=[];x.forEach(f=>f(t));};});
    await pg.goto('http://127.0.0.1:8945/?level='+id);
    await pg.waitForFunction(()=>window.Prismfall,null,{polling:200});
    const step=async(n=1)=>pg.evaluate(n=>{for(let i=0;i<n;i++)__advance(50);},n);
    await step(4); await pg.click('#primary'); await step(6);
    return {pg,step,snap:()=>pg.evaluate(()=>Prismfall.snapshot())};
  }
  // Warden counts across campaign worlds
  const counts={};
  for (const id of ['vesper-01','vesper02','vesper08','ember01','ember05','solenne01','solenne08']) {
    const {pg,snap}=await open(id); const s=await snap();
    counts[id]=s.walkers.length;
    console.log(id,'wardens',s.walkers.length,s.walkers.map(w=>w.color).join(','));
    if(id==='vesper-01'){
      const bonus=await pg.evaluate(()=>Prismfall.levelData().platforms.filter(p=>p.route==='bonus').map(p=>p.color));
      console.log('vesper01 bonus colours',bonus);
      assert.deepEqual(bonus,['gold','teal','rose'],'colour islands minute one');
      await pg.screenshot({path:'artifacts/campaign-20261217/01-vesper01-colour.png'});
    }
    if(id==='ember01') await pg.screenshot({path:'artifacts/campaign-20261217/02-ember01-wardens.png'});
    await pg.close();
  }
  assert.equal(counts['vesper-01'],0); assert.equal(counts['vesper02'],1);
  assert.equal(counts['ember01'],2); assert.equal(counts['solenne01'],3);
  // HUD geometry in boss: toast / boss-bar / footer must not overlap
  {
    const {pg,step}=await open('boss'); await step(10);
    const rects=await pg.evaluate(()=>{const r=id=>{const e=document.getElementById(id),b=e.getBoundingClientRect();
      return {id,top:b.top,bottom:b.bottom,left:b.left,right:b.right,hidden:e.hidden};};
      return [r('toast'),r('boss-bar'),r('play-footer'),r('hud')];});
    console.log('hud rects',JSON.stringify(rects));
    const vis=rects.filter(r=>!r.hidden && r.bottom>r.top);
    for(let i=0;i<vis.length;i++)for(let j=i+1;j<vis.length;j++){
      const a=vis[i],c=vis[j];
      const overlap=a.left<c.right&&c.left<a.right&&a.top<c.bottom&&c.top<a.bottom;
      assert.ok(!overlap,`HUD overlap ${a.id} vs ${c.id}`);
    }
    await pg.screenshot({path:'artifacts/campaign-20261217/03-boss-hud.png'});
    await pg.close();
  }
  // Campaign stomp: route bot (progression style) + jump warden ahead
  {
    const {pg,step,snap}=await open('vesper02');
    const data=await pg.evaluate(()=>Prismfall.levelData());
    const route=data.platforms.filter(p=>!p.route||p.route==='upper').sort((a,b)=>a.x-b.x);
    let current=0,jumping=false,stomped=false,s;
    await pg.keyboard.down('KeyD');
    for(let frame=0;frame<900 && !stomped;frame++){
      s=await snap();
      if(s.stomp.count>0){stomped=true;break;}
      if(s.state==='dead'){await pg.keyboard.up('KeyD');await pg.keyboard.press('Space');await step(6);await pg.keyboard.down('KeyD');current=0;jumping=false;continue;}
      if(s.state!=='playing')break;
      const p=route[Math.min(current,route.length-1)],next=route[Math.min(current+1,route.length-1)];
      const aim=await pg.evaluate(([x,y])=>Prismfall.project(x,y),[s.player.x+5,s.player.y+.1]);
      await pg.mouse.move(aim.x,aim.y);
      const w=s.walkers.find(w=>w.alive);
      if(!jumping&&s.player.grounded&&w&&w.x-s.player.x>0.6&&w.x-s.player.x<2.4&&Math.abs(w.y-s.player.y)<1.2){
        await pg.keyboard.down('Space');jumping=true;
      } else if(!jumping&&s.player.grounded&&s.player.x>p.x+p.width/2-.55){
        await pg.keyboard.down('Space');jumping=true;
      }
      if(jumping&&s.player.x>next.x-.45)await pg.keyboard.up('KeyD');
      if(jumping&&s.player.grounded&&s.player.x>p.x+p.width/2+.1){
        current++;jumping=false;await pg.keyboard.up('Space');await pg.keyboard.down('KeyD');
      }
      await step(1);
    }
    s=await snap();
    console.log('campaign stomp',stomped,'count',s.stomp.count,'points',s.stomp.points,'lives',s.lives,'state',s.state,'x',s.player.x.toFixed(1));
    await pg.screenshot({path:'artifacts/campaign-20261217/04-vesper02-stomp.png'});
    assert.ok(stomped,'warden stomped in campaign');
    assert.ok(s.stomp.points>=100);
    await pg.close();
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync('artifacts/campaign-20261217/gate.json',JSON.stringify({counts,errors},null,2));
  await b.close(); srv.close();
  console.log('PASS campaign-wardens');
})().catch(e=>{console.error(e);process.exit(1);});
