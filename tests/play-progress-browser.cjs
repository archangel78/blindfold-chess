'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'), {createServer}=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/sol/.local/lib/node_modules/playwright');
const {Chess}=require('../public/chess-engine.js');
const dir=path.resolve(__dirname,'..'), assets=path.join(dir,'public');
const captures=process.env.PROGRESS_ARTIFACTS||path.join(dir,'artifacts','play-progress');
const KEY='bim.v5.active',REC='bim.v5.records',base='2ff694f4c1215b0b37edf5bdbf79ba0602c7ce92';
const long=process.env.PLAY_PROGRESS_FIVE_MINUTES==='1';
const baseline=execFileSync('git',['show',base+':public/game.js'],{cwd:dir});
const cue='.play-progress', artifact=(p,name)=>p.screenshot({path:path.join(captures,name+'.png')});
const game=(mode='hidden', moves=[], result=null, turns=[])=>({
  v:5,id:'play-streak-fixture',seed:311,createdAt:1,side:'w',boardMode:mode,help:({board:'board',empty:'moves',hidden:'last'})[mode],
  moves,turns,result,pending:null,...(result?{chances:[]}:{}),
});
const uci=m=>m.from+m.to+(m.promotion||'');
function fromSaved(save){
  const b=new Chess();
  for(const u of save.moves)b.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
  return b;
}
const server=createServer((req,res)=>{
  const m=String(req.url).match(/^\/(before|candidate)\/p\/blindfold-chess\/([a-z0-9-]+\.(?:html|css|js))?(?:\?.*)?$/);
  if(!m){res.writeHead(404).end();return;}
  const asset=m[2]||'index.html', file=path.join(assets,asset);
  if(!fs.existsSync(file)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',{js:'text/javascript',css:'text/css',html:'text/html'}[asset.split('.').at(-1)]);
  res.end(asset==='game.js'&&m[1]==='before'?baseline:fs.readFileSync(file));
});
(async()=>{
  fs.mkdirSync(captures,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port, b=await chromium.launch({headless:true}), errors=[];
  const btn=(p,name)=>p.getByRole('button',{name,exact:true}),tap=(p,name)=>btn(p,name).tap();
  const data=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
  async function frame(version,width,height,s){
    const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const p=await ctx.newPage();p.on('pageerror',err=>errors.push(err.message));
    const url=origin+'/'+version+'/p/blindfold-chess/';
    await p.goto(url);
    await p.evaluate(({k,state})=>localStorage.setItem(k,JSON.stringify(state)),{k:KEY,state:s});
    await p.reload();
    await p.getByRole('button',{name:/^Play a game/}).tap();
    return {p,ctx,url};
  }
  async function own(p){await p.getByRole('heading',{name:/^Your move$|^You’re in check$/}).waitFor();}
  const controls=p=>p.locator('[data-compose="submit"]');
  const enter=async(p,txt)=>{for(const c of txt)await p.locator('[data-compose="char"][data-value="'+c+'"]').tap();};
  const legalNames={p:'Pawn',n:'Knight',b:'Bishop',r:'Rook',q:'Queen',k:'King'};
  async function play(p,mode,preferred){
    await own(p);
    const s=await data(p),b=fromSaved(s);
    const eligible=b.moves({verbose:true}).filter(m=>!m.promotion&&!/#$/.test(m.san));
    const m=eligible.find(m=>uci(m)===preferred)||
      eligible.find(m=>['n','b','p'].includes(m.piece)&&!m.captured&&/^[a-h][3-6]$/.test(m.to))||eligible[0];
    assert.ok(m,'need a legal nonterminal move');
    if(m.piece!=='p')await tap(p,legalNames[m.piece]);
    if(mode==='empty')await p.locator('[data-square="'+m.to+'"]').tap();else await enter(p,m.to);
    await tap(p,'Play move');
    const ambiguity=p.locator('.move-prompt');
    if(await ambiguity.count()){
      const square=m.from;
      if(await p.locator('[aria-label="Starting file"]').count()) await enter(p,square[0]);
      if(await p.locator('[aria-label="Starting rank"]').count()) await enter(p,square[1]);
      await tap(p,'Play move');
    }
    await own(p);
    const settled=await data(p);
    assert.equal(settled.moves.length,s.moves.length+2);
    assert.equal(settled.moves[s.moves.length],uci(m));
    return m.san;
  }
  async function gameBest(p,pattern){
    await tap(p,'Play settings');
    assert.match(await p.locator('.play-progress-best').innerText(),pattern);
    await tap(p,'Close');
  }
  function shape(p){
    return p.evaluate(async()=>{
      window.scrollTo(0,0);await document.fonts.ready;await new Promise(requestAnimationFrame);

      const form=document.querySelector('[data-compose=submit]').getBoundingClientRect(),
        board=document.querySelector('.play-empty .board')?.getBoundingClientRect(),
        switcher=document.querySelector('.play-board-options').getBoundingClientRect();
      return {formBottom:Math.round(form.bottom*100)/100,boardTop:Math.round((board?.top||0)*100)/100,boardSize:Math.round((board?.width||0)*100)/100,
       switchTop:Math.round(switcher.top*100)/100,overflow:document.documentElement.scrollWidth>innerWidth,view:innerHeight};
    });
  }
  async function compare(mode,w,h,moves){
    const before=await frame('before',w,h,game(mode)), after=await frame('candidate',w,h,game(mode));
    await Promise.all([own(before.p),own(after.p)]);
    const log={before:[],after:[]}, since=Date.now();
    const beforeOpening=await shape(before.p), afterOpening=await shape(after.p);
    assert.deepEqual(beforeOpening,afterOpening,mode+' opening changed');
    assert.equal((await data(before.p)).moves.length,0);assert.equal((await data(after.p)).moves.length,0);
    for(let i=0;i<moves.length;i++){
      if(long&&mode==='hidden')await new Promise(r=>setTimeout(r,Math.max(0,[0,70000,144000][i]-(Date.now()-since))));
      const played=await Promise.all([play(before.p,mode,moves[i]),play(after.p,mode,moves[i])]);
      log.before.push(played[0]);log.after.push(played[1]);
      const need=i>=2?1:0;
      assert.equal(await after.p.locator(cue).count(),need);
      assert.equal(await before.p.locator(cue).count(),0);
    }
    const beforeShape=await shape(before.p),afterShape=await shape(after.p);
    assert.deepEqual(beforeShape,afterShape,mode+' earned cue must not move the board, mode selector or submit button');
    assert.ok(afterShape.formBottom<=h,'Play move needs scrolling to remain fully visible');
    await artifact(before.p,'before-'+mode+'-'+w);
    await artifact(after.p,'after-'+mode+'-'+w);
    assert.match(await after.p.locator(cue).innerText(),/3 moves without looking/);
    if(long&&mode==='hidden')await new Promise(r=>setTimeout(r,Math.max(0,235000-(Date.now()-since))));
    await Promise.all([before.p.goBack(),after.p.goBack()]);
    await Promise.all([before.p.getByRole('heading',{name:'Pick a game'}).waitFor(),after.p.getByRole('heading',{name:'Pick a game'}).waitFor()]);
    if(long&&mode==='hidden')await new Promise(r=>setTimeout(r,Math.max(0,297500-(Date.now()-since))));
    await Promise.all([before.p.getByRole('button',{name:/^Play a game/}).tap(),after.p.getByRole('button',{name:/^Play a game/}).tap()]);
    await Promise.all([own(before.p),own(after.p)]);
    assert.equal(await before.p.locator(cue).count(),0);assert.match(await after.p.locator(cue).innerText(),/3 moves without looking/);
    await before.p.getByRole('button',{name:'Game options'}).tap();
    assert.equal(await before.p.locator('.play-progress-best').count(),0);
    await gameBest(after.p,/Best this game without looking: 3/);
    if(long&&mode==='hidden')await new Promise(r=>setTimeout(r,Math.max(0,300000-(Date.now()-since))));
    assert.equal((await data(after.p)).result,null);
    assert.equal(await after.p.evaluate(k=>localStorage.getItem(k),REC),null);
    console.log('IN_PROGRESS_AB '+JSON.stringify({mode,minutes:((Date.now()-since)/60000).toFixed(2),baseline:log.before,candidate:log.after,beforeShape,afterShape}));
    await before.ctx.close();
    return after;
  }
  try{
    const opening=['e2e4','g1f3','b1c3'];
    const hidden=await compare('hidden',390,740,opening);
    if(long){await hidden.ctx.close();}
    else {
      const p=hidden.p;
      await p.reload();await own(p);
      assert.match(await p.locator(cue).innerText(),/3 moves without looking/);
      await tap(p,'Play settings');await tap(p,'Show the current position');await tap(p,'Hide board');
      assert.equal(await p.locator(cue).count(),0);assert.equal((await data(p)).pending.peeks,1);
      await gameBest(p,/3 in Hidden/);await play(p,'hidden');
      for(let i=0;i<3;i++)await play(p,'hidden');
      assert.match(await p.locator(cue).innerText(),/3 moves without looking/);
      await tap(p,'Play settings');await tap(p,'Move history');await tap(p,'Close');
      assert.equal(await p.locator(cue).count(),0);assert.equal((await data(p)).pending.movesLooks,1);
      await gameBest(p,/3 in Hidden/);await hidden.ctx.close();

      const empty=await compare('empty',360,710,opening), q=empty.p;
      await artifact(q,'after-resume-empty-360');
      await tap(q,'Pawn');await q.locator('[data-square="h8"]').tap();await tap(q,'Play move');
      assert.match(await q.locator('.pad-note').innerText(),/Not a legal move/);
      assert.match(await q.locator(cue).innerText(),/3 moves without looking/);assert.equal((await data(q)).pending.illegal,1);
      const illegalPly=(await data(q)).moves.length;
      await tap(q,'Clear');await play(q,'empty');
      assert.match(await q.locator(cue).innerText(),/4 moves without looking/);
      assert.equal((await data(q)).turns.find(t=>t.ply===illegalPly).illegal,1); // strict lifetime stats may still exclude it
      await gameBest(q,/4 on Empty board/);
      await tap(q,'Board');await tap(q,'Hidden');
      const mixed=await data(q);
      assert.equal(mixed.pending.mixedBoard,true);assert.equal(mixed.pending.seen,true);assert.equal(mixed.pending.looks,1);
      await play(q,'hidden');
      for(let i=0;i<2;i++)await play(q,'hidden');
      assert.equal(await q.locator(cue).count(),0);
      await play(q,'hidden');
      assert.match(await q.locator(cue).innerText(),/3 moves without looking/);
      await gameBest(q,/4 on Empty board · 3 in Hidden/);
      await empty.ctx.close();

      const young=await frame('candidate',360,710,game('hidden'));
      await own(young.p);
      await enter(young.p,'e4');
      await young.p.evaluate(()=>{
        document.querySelector('[data-compose="submit"]').click();
        document.querySelector('[data-click="board-mode"][data-value="board"]').click();
        document.querySelector('[data-click="board-mode"][data-value="hidden"]').click();
      });
      await own(young.p);
      assert.equal((await data(young.p)).pending.mixedBoard,true,'view change during bot work should break next turn');
      await play(young.p,'hidden');
      assert.equal((await data(young.p)).turns[1].mixedBoard,true);
      await young.ctx.close();

      const replay=['f2f3','e7e5','g2g4','d8h4'], result={type:'mate',winner:'b'};
      assert.equal(fromSaved({moves:replay}).isCheckmate(),true);
      const oldSummary=await frame('before',360,710,game('hidden',replay,result));
      assert.ok(await oldSummary.p.locator('#board .piece').count()>0,'reproduced baseline early final board leak');
      await artifact(oldSummary.p,'before-hidden-final-360');await oldSummary.ctx.close();
      for(const mode of ['hidden','empty','board']){
        const x=await frame('candidate',360,710,game(mode,replay,result)),v=x.p;
        await v.getByRole('heading',{name:'Checkmate. Computer wins.'}).waitFor();
        assert.equal(await v.getByRole('button',{name:'Play again',exact:true}).count(),1);
        assert.match(await v.locator('.move-list').innerText(),/Qh4#/);
        if(mode==='board')assert.ok(await v.locator('#board .piece').count()>0,'visible layout preserved');
        else{
          assert.equal(await v.locator('.board,.piece').count(),0);
          assert.equal(await btn(v,'Show final board').getAttribute('aria-expanded'),'false');
          if(mode==='hidden')await artifact(v,'after-hidden-final-360');
          await tap(v,'Show final board');
          assert.ok(await v.locator('#final-board .piece').count()>0);
          assert.equal(await btn(v,'Hide final board').getAttribute('aria-expanded'),'true');
          await tap(v,'Hide final board');assert.equal(await v.locator('#final-board').count(),0);
          await v.reload();assert.equal(await v.locator('.board,.piece').count(),0);
        }
        await x.ctx.close();
      }
    }
    assert.deepEqual(errors,[]);
    console.log(long?'PLAY_PROGRESS_FIVE_MINUTE_OK':'PLAY_PROGRESS_BROWSER_OK: earned cues only, no layout shift, no completion required, persisted game best, aid and mode resets, optional final board.');
  }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
