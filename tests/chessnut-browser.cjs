const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createServer}=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/sol/.local/lib/node_modules/playwright');
const production=path.join(__dirname,'../public');
const contents=process.env.PIECE_PUBLIC_DIR||production;
const isCandidate=!process.env.PIECE_PUBLIC_DIR;
const artifact=process.env.PIECE_CAPTURE;
const local=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://local/').pathname;
 const leaf=pathname==='/'?'index.html':pathname.slice(1);
 if(!/^[a-z0-9-]+\.(html|js|css)$/.test(leaf)){res.writeHead(404).end();return;}
 const file=path.join(contents,leaf);
 if(!fs.existsSync(file)){res.writeHead(404).end();return;}
 const ext=leaf.split('.').at(-1);
 res.writeHead(200,{'Content-Type':{html:'text/html',js:'application/javascript',css:'text/css'}[ext]});
 res.end(fs.readFileSync(file));
});
const capture=async(locator,name)=>{
 if(artifact)await locator.screenshot({path:path.join(artifact,name+'.png')});
};
(async()=>{
 if(artifact)fs.mkdirSync(artifact,{recursive:true});
 await new Promise(resolve=>local.listen(0,'127.0.0.1',resolve));
 let browser;
 try {
  const origin='http://127.0.0.1:'+local.address().port;
  browser=await chromium.launch();
  const report=[];
  for(const [w,h] of [[360,710],[390,740],[320,568]]){
   const context=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,isMobile:true,hasTouch:true});
   const p=await context.newPage();
   const errors=[],other=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(origin))other.push(r.url());});
   await p.goto(origin);
   await p.getByRole('button',{name:/Play a game/}).tap();
   const board=p.locator('#board'),cards=p.locator('.piece-keys');
   const pieces=board.locator('.piece');
   assert.equal(await pieces.count(),32);
   for(const color of ['white','black'])assert.equal(await board.locator('.piece.'+color).count(),16);
   assert.equal(await board.getByRole('button',{name:'White knight on g1'}).count(),1);
   assert.equal(await board.getByRole('button',{name:'Black knight on b8'}).count(),1);
   if(isCandidate){
    const payload=await pieces.evaluateAll(nodes=>nodes.map(svg=>{
     const use=svg.querySelector('use');
     const id=use.getAttribute('href');
     const g=document.querySelector(id+' g');
     const rendered=use.getBBox();
     const parent=svg.getBoundingClientRect();
     return {id,render:[rendered.x,rendered.y,rendered.width,rendered.height],svgWidth:parent.width,fill:getComputedStyle(g).fill,hidden:svg.getAttribute('aria-hidden')};
    }));
    assert.equal(new Set(payload.map(x=>x.id)).size,12);
    assert.ok(payload.every(p=>p.hidden==='true'&&p.fill==='rgb(45, 33, 55)'&&p.render[2]>26&&p.render[3]>35&&p.render[0]>=0&&p.render[1]>=0&&p.render[0]+p.render[2]<=48&&p.render[1]+p.render[3]<=48), JSON.stringify(payload));
    report.push({viewport:w+'x'+h,minSurfacePx:Math.min(...payload.map(q=>q.svgWidth)).toFixed(1)});
   }
   await capture(board,'board-'+w);
   await p.getByRole('button',{name:'Hidden',exact:true}).tap();
   assert.equal(await board.count(),0);
   assert.equal(await cards.getByRole('button').count(),6);
   assert.equal(await cards.getByRole('button',{name:'Bishop',exact:true}).count(),1);
   if(isCandidate)assert.equal(await cards.locator('.piece.white use').count(),6);
   await capture(cards,'entry-'+w);
   await p.getByRole('button',{name:'Empty board',exact:true}).tap();
   assert.equal(await board.locator('.piece').count(),0);
   await board.getByRole('button',{name:'e4',exact:true}).tap();
   await p.getByRole('button',{name:'Play move',exact:true}).tap();
   await p.getByRole('button',{name:'Board',exact:true}).tap();
   await p.locator('.last-cue').waitFor();
   assert.equal(await board.getByRole('button',{name:'White pawn on e4'}).count(),1);
   assert.deepEqual(errors,[]);assert.deepEqual(other,[]);
   await context.close();
  }
  if(isCandidate){
   const p=await browser.newPage();const requests=[];p.on('request',r=>requests.push(r.url()));
   const bundle=new URL('file://'+path.join(__dirname,'../dist/board-in-mind.html'));
   await p.goto(bundle.href);
   await p.getByRole('button',{name:/Play a game/}).click();
   assert.equal(await p.locator('#board .piece use').count(),32);
   const offline=await p.locator('#board .piece use').first().evaluate(u=>u.getBBox().width);
   assert.ok(offline>27);
   assert.deepEqual(requests,[bundle.href]);
   console.log('CHESSNUT_MOBILE_AND_OFFLINE_OK',JSON.stringify(report));
  }
 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>local.close(resolve));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
