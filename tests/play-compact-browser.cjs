const a=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/sol/.local/lib/node_modules/playwright');
const server=http.createServer((q,r)=>{
 const name=new URL(q.url,'http://local/').pathname.split('/').at(-1)||'index.html',file=path.join(__dirname,'../public',name);
 if(!/^[a-z0-9-]+\.(js|css|html)$/.test(name)||!fs.existsSync(file)){r.writeHead(404);return r.end();}
 r.writeHead(200,{'Content-Type':{js:'application/javascript',css:'text/css',html:'text/html; charset=utf-8'}[name.split('.').at(-1)]});r.end(fs.readFileSync(file));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({headless:true});
 try{
  const endpoint=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/';
  for(const [width,height] of [[320,568],[360,600],[360,710],[740,390]]){
   const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   const ok=true,errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(endpoint);
   const tap=async(name)=>p.getByRole('button',{name,exact:true}).tap({timeout:3500});
   const choose=k=>p.locator('[data-square="'+k+'"]');
   const game=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('bim.v5.active')));
   await p.locator('[data-route=play]').tap();await tap('Empty board');
   if(ok){await tap('Play settings');await p.locator('[data-click=new]').tap();await tap('Play as White');}
   const metrics=()=>p.evaluate(()=>{
    window.scrollTo(0,0);
    const rect=s=>{const n=document.querySelector(s),r=n?.getBoundingClientRect();return r?{w:Math.round(r.width*100)/100,h:Math.round(r.height*100)/100,bottom:Math.round(r.bottom)}:null;};
    return {board:rect('.play-empty .board'),square:rect('.play-empty [data-square="e4"]'),submit:rect('[data-compose=submit]'),scrollWidth:document.documentElement.scrollWidth,innerWidth};
   });
   const initial=await metrics();
   if(ok){
    a.equal(initial.board&&initial.board.w>=200,true,'keep grid large enough to tap');
    a.equal(initial.square&&initial.square.w>=24&&initial.square.h>=24,true,'square tap targets');
    a.equal(initial.scrollWidth,initial.innerWidth);
   }
   {
     await choose('e4').tap({timeout:3000});const drafted=await metrics();
     await tap('Play move');await p.getByText('Computer: e5',{exact:true}).waitFor({timeout:3500});
     await tap('Knight');await choose(ok?'f3':'c3').tap({timeout:3500});const recent=await metrics();await tap('Play move');
     await p.waitForFunction(()=>JSON.parse(localStorage.getItem('bim.v5.active')).moves.length===4,{},{timeout:3500});
     let longest=null;
     if(ok){await tap('Knight');await choose('c3').tap({timeout:3500});await tap('Play move');await p.waitForFunction(()=>document.querySelector('.play-progress')?.textContent.includes('3 moves without looking'),{},{timeout:3500});longest=await metrics();
     a.ok(longest.submit.bottom<=height+8,'submit in reach after earned streak: '+JSON.stringify(longest));}
     const before=(await game()).moves;await p.goBack();await p.locator('[data-route=play]').tap();
     const after=(await game()).moves;a.deepEqual(before,after);a.deepEqual(after.slice(0,3),['e2e4','e7e5',ok?'g1f3':'b1c3']);
     if(ok){a.ok(drafted.submit.bottom<=height+8,'first submit in reach: '+JSON.stringify(drafted));a.ok(recent.submit.bottom<=height+8,'submit in reach after SAN: '+JSON.stringify(recent));if(width===740)a.ok(recent.board.bottom<=height+8,'board next to controls in landscape');}
     console.log(JSON.stringify({width,height,initial,drafted,recent,longest,moves:after,returned:true,errors}));
     if(process.env.COMPACT_SCREEN==='1'&&(width===320||width===740))await p.screenshot({path:__dirname+'/compact-play-'+width+'.png',fullPage:true});
   }
   if(width===320){
    const bishop=await p.locator('[data-compose=piece][data-value=b] span').evaluate(e=>({height:e.getBoundingClientRect().height,line:parseFloat(getComputedStyle(e).lineHeight)}));
    a.ok(bishop.height<=bishop.line+1,'Bishop stays legible without splitting on a standard short viewport');
    await p.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    const reflow=await metrics();a.equal(reflow.innerWidth,reflow.scrollWidth,'text enlargement stays within page width');
   }
   a.deepEqual(errors,[],width+' page errors');
   await p.close();
  }
  console.log('PLAY_COMPACT_BROWSER_OK');
 }finally{await b.close();server.close();}
})().catch(e=>{server.close();console.error(e);process.exit(1)});
