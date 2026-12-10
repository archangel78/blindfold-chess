'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path'),http=require('node:http');
const {pathToFileURL}=require('node:url'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/sol/.local/lib/node_modules/playwright');
global.BOARD_CHESS=require('../public/chess-engine');global.BIM_PLAY=require('../public/play-core');
const P=BIM_PLAY, out=path.resolve(__dirname,'../artifacts/v6'), root=path.resolve(__dirname,'../public'),
axe=process.env.AXE_FILE||'/home/sol/projects/worktrees/sol-design-toolchain-pilot/node_modules/axe-core/axe.min.js';
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((q,r)=>{
 const f=new URL(q.url,'http://localhost/').pathname.split('/').at(-1)||'index.html';
 if(!/^[a-z-]+\.(html|css|js)$/.test(f)||!fs.existsSync(path.join(root,f))){r.writeHead(404);return r.end();}
 r.writeHead(200,{'Content-Type':{html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript'}[f.split('.').at(-1)],'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"});r.end(fs.readFileSync(path.join(root,f)));
});
const route=(p,v)=>p.locator('[data-route="'+v+'"]'),act=(p,v)=>p.locator('[data-click="'+v+'"]'),pad=(p,v)=>p.locator('[data-pad="'+v+'"]'),sq=(p,v)=>p.locator('[data-square="'+v+'"]');
const screen=(p,s)=>p.locator('#main[data-screen="'+s+'"]').waitFor();
const storage=(p,k)=>p.evaluate(k=>JSON.parse(localStorage.getItem('bim.v5.'+k)),k);
const title=p=>p.locator('main h1');
const comp=(p,a,v)=>p.locator('[data-compose="'+a+'"]'+(v?'[data-value="'+v+'"]':''));
const playKeys=async(p,piece,square)=>{if(piece!=='p')await comp(p,'piece',piece).tap();for(const ch of square)await comp(p,'char',ch).tap();await comp(p,'submit').tap();};
const target=async p=>(await title(p).innerText()).match(/Find ([a-h][1-8])/)[1];
const fromSAN=s=>{const g=new P.Chess();return s.split(' ').map(x=>P.uci(g.move(x)));};
async function fixture(p,moves,side='w',help='last'){
 await p.evaluate(({moves,side,help})=>localStorage.setItem('bim.v5.active',JSON.stringify({v:5,id:'fixture',seed:28,side,help,createdAt:Date.now(),moves,turns:[],result:null,pending:null})),{moves,side,help});await p.reload();await screen(p,'play');
}
async function snap(p,n,check=true){
 a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+' overflow');
 if(check){
  if(!await p.evaluate(()=>!!window.axe)) await p.addScriptTag({path:axe});
  const v=await p.evaluate(async()=>(await window.axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa']})).violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>[n.target,n.failureSummary])})));
  a.deepEqual(v,[],n);
 }
 await p.screenshot({path:path.join(out,n+'.png'),fullPage:true});
 if(process.env.BIM_CAPTURE_HTML)fs.writeFileSync(path.join(out,n+'.html'),await p.content());
 console.log(n+' OK');
}
async function ready(p){await p.waitForFunction(()=>/Your move|in check|Computer played/.test(document.querySelector('main h1')?.textContent));}
(async()=>{
 await new Promise((r,j)=>server.listen(0,'127.0.0.1',r).once('error',j));
 const base=process.env.BIM_BASE||'http://127.0.0.1:'+server.address().port+'/p/blindfold-chess/';
 const before=process.env.BIM_BEFORE, b=await chromium.launch({headless:true});
 const errors=[],net=[];
 const open=async(w=390,h=740,opt={})=>{
  const c=await b.newContext({viewport:{width:w,height:h},isMobile:w<700,hasTouch:w<700,reducedMotion:opt.motion||'reduce'});
  await c.addInitScript({path:axe});const p=await c.newPage();
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Content Security Policy'))errors.push(m.text().slice(0,180));});
  if(!opt.before)p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('file:')&&!r.url().startsWith('data:'))net.push(r.url());});
  await p.goto(opt.before||base);return p;
 };
 try{
  if(before){
   const p=await open(390,740,{before});a.equal(await title(p).innerText(),'Play');
   const t0=Date.now();await p.locator('[data-page="run"]').tap();a.equal(await p.locator('.setup-rows').count(),1);
   await p.locator('[data-click="run-start"]').tap();a.match(await title(p).innerText(),/Find [a-h][1-8]/);
   fs.writeFileSync(path.join(out,'baseline-time.json'),JSON.stringify({elapsed_ms:Date.now()-t0,actions:2}));
   await p.screenshot({path:path.join(out,'baseline-square.png')});
   console.log('Matched V5 baseline: 2 actions from entry, 3 setup groups; V6 should be 1 action, 0 setup groups.');
   await p.close();
  }
  const p=await open(360,710,{motion:'no-preference'});
  await p.context().tracing.start({screenshots:true,snapshots:true});await snap(p,'01-picker-360');
  a.equal(await storage(p,'active'),null);a.equal(await p.locator('input,textarea').count(),0);
  await route(p,'play').tap();await screen(p,'play');await snap(p,'02-play-360');
  a.equal(await p.locator('.pad').count(),0);await sq(p,'e2').tap();await sq(p,'e4').tap();await ready(p);
  const g=await storage(p,'active');a.equal(g.moves[0],'e2e4');
  a.ok(P.replay(g.moves));a.equal(await title(p).innerText(),'Your move');a.equal(await p.locator('.last-cue').innerText(),'Computer: e5');
  a.doesNotMatch(await p.locator('main').innerText(),/e7.*e5|Glance|Peek|Last move/);
  await p.getByRole('button',{name:'Hidden',exact:true}).tap();a.equal(await p.locator('.board,.move-list').count(),0);
  await snap(p,'03-blind-360');await act(p,'game-tools').tap();await act(p,'peek').tap();await p.getByRole('dialog').waitFor();await snap(p,'04-show-board-360');
  await act(p,'close').tap();await act(p,'game-tools').tap();await act(p,'history').tap();a.deepEqual(await p.locator('.move-list b').allTextContents(),['e4','e5']);
  await act(p,'close').tap();await p.reload();a.equal((await storage(p,'active')).pending.peeks,1);a.equal((await storage(p,'active')).pending.movesLooks,1);
  await playKeys(p,'k','e3');a.match(await p.locator('.pad-note').innerText(),/Not a legal move/);
  await comp(p,'clear').tap();await playKeys(p,'n','f3');await ready(p);
  const resumed=await storage(p,'active');a.equal(resumed.moves[2],'g1f3');a.equal(P.clean(resumed.turns.at(-1)),false);
  await p.goBack();await screen(p,'home');a.equal(await route(p,'play').locator('strong').innerText(),'Play a game');a.match(await route(p,'play').innerText(),/Game in progress/);
  await route(p,'play').tap();await screen(p,'play');a.equal((await storage(p,'active')).moves.length,4);
  await fixture(p,fromSAN('a4 h5 a5 h4 a6 h3 axb7 hxg2'));
  await playKeys(p,'p','a8');await p.locator('[data-promo="q"]').tap();a.equal((await storage(p,'active')).moves.at(-1),'b7a8q');
  await fixture(p,fromSAN('f3 e5 g4'),'b');await playKeys(p,'q','h4');a.match(await title(p).innerText(),/You win/);a.ok((await storage(p,'active')).summary.blind);
  await route(p,'back').tap();await screen(p,'home');
  console.log('Play: direct e4, SAN e5, hidden board, hint/history reload, invalid move, promotion, complete no-board game, Back OK');

  const rc=await open(390,740,{motion:'no-preference'});await rc.clock.install();
  const start=Date.now();await route(rc,'run').tap();await screen(rc,'run');const first=await target(rc);fs.writeFileSync(path.join(out,'candidate-time.json'),JSON.stringify({elapsed_ms:Date.now()-start,actions:1}));
  a.equal(await rc.locator('.piece').count(),32);a.equal(await rc.locator('.rank,.file').count(),0);a.ok(await rc.locator('#run-clock').isVisible());a.equal(await rc.locator('.setup-rows').count(),0);
  const wrong=first==='e4'?'d4':'e4';await sq(rc,wrong).tap();await rc.clock.runFor(400);a.equal(await target(rc),first);a.match(await rc.locator('.run-foot').innerText(),/Try again/);
  await sq(rc,first).tap();a.notEqual(await target(rc),first);a.doesNotMatch(await rc.locator('main').innerText(),/\bmiss(?:es|ed)?\b/i);await snap(rc,'05-square-run-390');
  await rc.clock.fastForward(31000);await rc.locator('.victory').waitFor();
  a.equal(await title(rc).innerText(),'1');a.match(await rc.locator('.result-card').innerText(),/PERSONAL BEST/);
  a.equal(await rc.locator('.burst i').count(),12);await snap(rc,'06-record-390');
  await act(rc,'run-mode').tap();a.equal(await title(rc).innerText(),'Name this square');a.equal(await act(rc,'run-mode').innerText(),'New Find round');a.ok(await act(rc,'run-mode').boundingBox().then(b=>b.y+b.height<740));a.ok(await pad(rc,'8').boundingBox().then(b=>b.y+b.height<740));await snap(rc,'07-name-390');
  await act(rc,'run-mode').tap();a.match(await title(rc).innerText(),/^Find /);
  await rc.goBack();await screen(rc,'home');
  console.log('Square Run: one tap to first target; wrong stays; record + animation; inline mode; browser Back ('+(Date.now()-start)+'ms total test)');
  await rc.context().close();

  const t=await open(390,730);await route(t,'finish').tap();await screen(t,'finish');await snap(t,'08-finish-390');a.equal(await t.locator('.setup-rows').count(),0);
  a.equal(await title(t).innerText(),'Study the board');a.ok(await t.locator('.board .piece').count()>0);
  await act(t,'finish-study-done').tap();a.equal(await t.locator('.board').count(),0);
  a.match(await t.locator('.finish-cue').innerText(),/Kh6/);a.doesNotMatch(await t.locator('main').innerText(),/Mate in|Win material/i);
  await playKeys(t,'q','h4');await t.locator('.tactic-result[data-result=blind]').waitFor();a.equal(await t.locator('.board').count(),0);await snap(t,'09-finish-win-390');
  await act(t,'finish-next').tap();a.equal(await title(t).innerText(),'Study the board');await t.goBack();await screen(t,'home');
  await route(t,'settings').tap();await screen(t,'settings');
  a.equal(await t.locator('[data-click^=pref-]').count(),0);
  await t.goBack();await screen(t,'home');await route(t,'run').tap();
  await t.getByRole('button',{name:'Square Run settings',exact:true}).tap();
  await t.getByRole('button',{name:'Black',exact:true}).tap();await t.getByRole('button',{name:'Hide',exact:true}).tap();
  await t.getByRole('button',{name:'Done',exact:true}).tap();
  await t.goBack();await screen(t,'home');await route(t,'run').tap();a.match(await t.locator('.run-head').innerText(),/BLACK SIDE/i);
  a.equal(await t.locator('.piece').count(),0);
  await t.goBack();await route(t,'finish').tap();
  await t.getByRole('button',{name:'Blind Finish settings',exact:true}).tap();
  await snap(t,'10-settings-390');
  await t.getByRole('button',{name:'2 seconds',exact:true}).tap();
  await t.getByRole('button',{name:'Done',exact:true}).tap();
  a.equal(await t.locator('#finish-clock').count(),0);
  await act(t,'finish-next').tap();a.ok(await t.locator('#finish-clock').isVisible());
  await t.locator('[data-compose="piece"]').first().waitFor({timeout:3500});a.equal(await t.locator('.board').count(),0);
  await act(t,'finish-peek').tap();a.equal(await t.locator('#finish-peek-board').count(),1);await act(t,'finish-hide-peek').tap();
  console.log('Blind Finish: actual prior board hides, legal reply visible, solve/return boardless, timer via Settings, separate peek');
  await p.context().tracing.stop({path:path.join(out,'v6-touch.zip')});
  const big=await open();await big.evaluate(()=>document.documentElement.style.fontSize='32px');
  await snap(big,'11-text-200',false);await route(big,'run').tap();await snap(big,'12-run-200',false);
  const desk=await open(1366,900);await snap(desk,'13-picker-desktop');
  if(!process.env.BIM_BASE){
   const f=await open();await f.context().setOffline(true);await f.goto(pathToFileURL(path.resolve(root,'../dist/board-in-mind.html')).href);
   await route(f,'play').tap();await sq(f,'e2').tap();await sq(f,'e4').tap();await ready(f);console.log('Standalone verified offline');
  }
  a.deepEqual(errors,[]);a.deepEqual(net,[]);console.log('V6 BROWSER PASS');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
