'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/sol/.local/lib/node_modules/playwright');
const {Chess}=require('../public/chess-engine.js');
const dir=path.resolve(__dirname,'..'), publicDir=path.join(dir,'public');
const artifacts=process.env.PLAY_V7_ARTIFACTS||path.join(dir,'artifacts','play-v7');
const key='bim.v5.active',prefix='/p/blindfold-chess/';
const legal=input=>{const ch=new Chess();for(const u of input)ch.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});return ch;};
const fixture=(moves=[],help='last',boardMode='hidden',side='w',pending)=>{
  legal(moves);
  return {v:5,id:'qa-'+moves.length,seed:311,createdAt:1,side,help,...(boardMode?{boardMode}:{}),moves:[...moves],turns:[],result:null,pending:pending??{help,seen:false,peeks:0,looks:0,movesLooks:0,illegal:0,ms:0}};
};
const serve=createServer((req,res)=>{
  const q=new URL(req.url,'http://localhost').pathname;
  if(!q.startsWith(prefix)){res.writeHead(404).end();return;}
  const name=q.slice(prefix.length)||'index.html';
  if(!/^[a-z0-9-]+\.(html|js|css)$/.test(name)){res.writeHead(404).end();return;}
  const file=name==='styles.css'&&process.env.PLAY_V7_STYLE?process.env.PLAY_V7_STYLE:path.join(publicDir,name);
  if(!fs.existsSync(file)){res.writeHead(404).end();return;}
  const as=name.split('.').at(-1);res.setHeader('Content-Type',{html:'text/html',js:'text/javascript',css:'text/css'}[as]);
  let buffer=fs.readFileSync(file);
  if(as==='html'&&!buffer.includes('move-entry.js'))buffer=buffer.toString().replace('<script src="game.js" defer>', '<script src="move-entry.js" defer></script><script src="game.js" defer>');
  if(name==='styles.css'&&!process.env.PLAY_V7_STYLE&&!buffer.includes('.piece-keys'))buffer=buffer.toString()+'\n.play-board-options{margin-bottom:9px}.play-board-options .segments{grid-template-columns:repeat(3,minmax(0,1fr))}.piece-keys{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}.piece-key{box-sizing:border-box;min-width:0;padding:3px 1px 4px;border:1px solid var(--line);border-radius:7px;background:var(--white);font-size:.69rem;min-height:44px;display:grid;place-items:center}.piece-key .piece{width:22px;height:22px}.piece-key[aria-pressed=true]{background:var(--lilac);border-color:var(--purple)}.move-draft{display:flex;gap:6px;flex-wrap:wrap}.move-draft span{color:var(--muted)}.move-pad:empty{display:none}.play-empty+.move-entry{margin-top:9px}';
  res.end(buffer);
});
(async()=>{
 fs.mkdirSync(artifacts,{recursive:true});
 await new Promise(resolve=>serve.listen(0,'127.0.0.1',resolve));
 const root='http://127.0.0.1:'+serve.address().port+prefix,b=await chromium.launch({headless:true});
 const errors=[];
 const button=(p,name)=>p.getByRole('button',{name,exact:true});
 const tap=(p,name)=>button(p,name).tap();
 const item=(p,k)=>p.locator('[data-compose="char"][data-value="'+k+'"]');
 const chars=async(p,s)=>{for(const k of s)await item(p,k).tap();};
 const square=(p,s)=>p.locator('[data-square="'+s+'"]');
 const save=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const nocommit=async(p,n)=>a.equal((await save(p)).moves.length,n);
 const native=async(p,who='White')=>{await p.getByRole('heading',{name:/Your move|You’re in check/}).waitFor();a.match(await p.locator('.match-head .eyebrow').innerText(),new RegExp(who,'i'));};
 const frame=async(width,height,state=null)=>{
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(root);
  if(state)await p.evaluate(({k,state})=>localStorage.setItem(k,JSON.stringify(state)),{k:key,state});
  if(state)await p.reload();
  await p.getByRole('button',{name:/Play a game/}).tap();
  return {p,c};
 };
 async function move(p,name,at,origin,mode='hidden'){
   if(name!=='Pawn')await tap(p,name);
   if(mode==='empty')await square(p,at).tap();else await chars(p,at);
   await tap(p,'Play move');
   if(origin){
    a.match(await p.locator('.move-prompt').innerText(),/more than one start/i);
    await chars(p,origin);await tap(p,'Play move');
   }
 }
 async function box(p,loc,name,visible=false){
   const w=await p.evaluate(()=>innerWidth),h=await p.evaluate(()=>innerHeight),x=await loc.boundingBox();
   a.ok(x&&x.width>=1&&x.x>=0&&x.x+x.width<=w+1,name+' horizontally clipped');
   if(visible)a.ok(x.y>=0&&x.y+x.height<=h+1,name+' clipped below screen: '+JSON.stringify(x)+' in '+h);
   a.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' overflow');
 }
 try{
   for(const [w,h] of [[360,710],[390,740]]){
    const {p,c}=await frame(w,h);
    await native(p);
    a.equal(await p.locator('#board .piece').count(),32);
    await square(p,'e2').tap();await square(p,'e4').tap();
    await native(p);a.equal((await save(p)).moves[0],'e2e4');
    a.match(await p.locator('.last-cue').innerText(),/^Computer: \S+$/);
    await tap(p,'Hidden');a.equal(await p.locator('#board,.memory-rack').count(),0);
    a.equal(await button(p,'Pawn').getAttribute('aria-pressed'),'true');
    await box(p,button(p,'Play move'),'hidden Play move',true);
    await p.screenshot({path:path.join(artifacts,'hidden-'+w+'.png')});
    await tap(p,'Empty board');a.equal(await p.locator('.play-empty [data-square]').count(),64);
    a.equal(await p.locator('.play-empty .piece,.play-empty .last, .play-empty .selected').count(),0);
    a.match(String(await square(p,'e4').getAttribute('aria-label')),/^e4$/);
    a.equal(await square(p,'a8').count(),1);
    await box(p,button(p,'Play move'),'empty Play move');
    await p.screenshot({path:path.join(artifacts,'empty-'+w+'.png')});
    await p.goBack();
    await p.getByRole('heading',{name:'Pick a game'}).waitFor();
    const card=p.getByRole('button',{name:/Play a game/});a.equal(await card.locator('strong').innerText(),'Play a game');
    a.match(await card.locator('small').innerText(),/Game in progress/);
    await c.close();
   }
   {
     const {p,c}=await frame(360,710,fixture());
     await tap(p,'Knight');await chars(p,'f3');await nocommit(p,0);await tap(p,'Play move');await native(p);
     a.equal((await save(p)).moves[0],'g1f3');a.equal((await save(p)).turns[0].help,'last');
     await c.close();
   }
   {
     const {p,c}=await frame(390,740,fixture([],'moves','empty'));
     await tap(p,'Knight');await square(p,'c3').tap();await nocommit(p,0);
     a.equal(await p.locator('.play-empty .selected').count(),1);await tap(p,'Play move');await native(p);
     a.equal((await save(p)).moves[0],'b1c3');a.equal((await save(p)).turns[0].help,'moves');
     await p.reload();await native(p);
     a.equal(await button(p,'Empty board').getAttribute('aria-pressed'),'true');
     a.equal((await save(p)).pending.seen,false);a.equal(await p.locator('.play-empty .piece').count(),0);
     await c.close();
   }
   {
     const {p,c}=await frame(360,710,fixture(['e2e4'],'last','hidden','b'));
     await native(p,'Black');a.equal(await button(p,'Pawn').getAttribute('aria-pressed'),'true');
     await chars(p,'e5');await nocommit(p,1);await tap(p,'Play move');
     await native(p,'Black');a.equal((await save(p)).moves[1],'e7e5');await c.close();
   }
   {
     const {p,c}=await frame(390,740,fixture(['g1f3','a7a6','d2d4','a6a5']));
     await move(p,'Knight','d2');await nocommit(p,4);
     a.match(await p.locator('.move-prompt').innerText(),/file your piece starts/);
     a.equal(await p.getByRole('group',{name:'Starting file'}).getByRole('button').count(),8);
     a.doesNotMatch(await p.locator('.move-entry').innerText(),/\bf3\b|\bb1\b/);
     await chars(p,'a');await tap(p,'Play move');a.match(await p.locator('.pad-note').innerText(),/doesn’t match/);
     await tap(p,'Edit move');a.equal(await p.locator('.move-prompt').count(),0);
     await tap(p,'Play move');await chars(p,'f');await tap(p,'Play move');await native(p);
     a.equal((await save(p)).moves[4],'f3d2');await c.close();
   }
   {
     const {p,c}=await frame(360,710,fixture(['d2d4','g7g6','f2f4','e7e5']));
     await move(p,'Pawn','e5','d');await native(p);
     a.equal((await save(p)).moves[4],'d4e5');await c.close();
   }
   {
     const {p,c}=await frame(390,740,fixture(['e2e4','e7e5','g1f3','b8c6','f1c4','g8f6'],'moves','empty'));
     await move(p,'King','g1',null,'empty');await native(p);
     a.equal((await save(p)).moves[6],'e1g1');await c.close();
   }
   {
     const {p,c}=await frame(360,710,fixture(['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2']));
     await move(p,'Pawn','a8');await nocommit(p,8);
     a.equal(await p.getByRole('group',{name:'Promotion'}).count(),1);
     await tap(p,'Cancel');await nocommit(p,8);a.equal(await p.getByRole('group',{name:'Promotion'}).count(),0);
     await tap(p,'Play move');await tap(p,'Knight');await native(p);
     a.equal((await save(p)).moves[8],'b7a8n');await c.close();
   }
   {
     const {p,c}=await frame(390,740,fixture(['e2e4','d7d5','e4d5','d8d5','b1c3','d5e4']));
     await p.getByRole('heading',{name:'You’re in check'}).waitFor();
     await move(p,'Pawn','a3');a.match(await p.locator('.pad-note').innerText(),/Not a legal move/);
     await tap(p,'Clear');await move(p,'Knight','e4');await native(p);
     a.equal((await save(p)).moves[6],'c3e4');await c.close();
   }
   {
     const {p,c}=await frame(390,740,fixture(['e2e4','e7e5'],'moves',null));
     const prior=await save(p);a.equal(prior.boardMode,'hidden');a.equal(prior.pending.seen,true);
     a.equal((await button(p,'Hidden').getAttribute('aria-pressed')),'true');
     await tap(p,'Play settings');await tap(p,'Move history');
     a.match(await p.locator('dialog .move-list').innerText(),/e4[\s\S]*e5/);a.equal((await save(p)).pending.movesLooks,1);
     await tap(p,'Close');await tap(p,'Play settings');await tap(p,'Show the current position');
     a.equal(await p.locator('#peek-board .piece').count(),32);a.equal((await save(p)).pending.peeks,1);
     await tap(p,'Hide board');a.equal(await p.locator('#board').count(),0);
     await c.close();
   }
   a.deepEqual(errors,[]);
   console.log('PLAY_V7_BROWSER_OK: 360×710 and 390×740 touch, e4/e5, Nf3/Nc3, dark-side/legal bot, true empty board, SAN, Back and fixed card identity, ambiguous knight/pawn, castle, promotion, in-check recovery, and versioned migration/aid accounting.');
 }finally{await b.close();serve.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
