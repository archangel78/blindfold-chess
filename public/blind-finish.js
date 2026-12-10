const BIM_FINISH=(function(){
 const V=BIM_VIEW,P=BIM_PLAY,A=BIM_AI;
 const timings=[0,8,4,2];
 const verified=p=>p.lead.length===1&&['changes-winner','forced-evasion'].includes(p.transition);
 const authored=BIM_STUDIES.filter(verified);
 const real=(typeof BIM_REAL_STUDIES==='undefined'?[]:BIM_REAL_STUDIES).filter(verified);
 const studyDeck=[...authored,...real];
 const transferIds=new Set(studyDeck.map(p=>p.id));
 const longDeck=(typeof BIM_LONG_STUDIES==='undefined'?[]:BIM_LONG_STUDIES).filter(p=>p.lead.length===2&&transferIds.has(p.base));
 const longIds=new Set(longDeck.map(p=>p.id));
 const color=x=>x==='w'?'White':'Black';
 const api=()=>BIM_MOVE;
 const targetKey=id=>String(id).replace(/-line2$/,'');
 const density=p=>Number.isInteger(p.pieces)?p.pieces:p.preview.split(' ')[0].replace(/[^kqrbnp]/gi,'').length;
 const standardById=new Map(studyDeck.map(p=>[p.id,p]));
 const sparse=studyDeck.filter(p=>density(p)<=7);
 const warmup=sparse.filter(p=>p.rank<2);
 const longSparse=longDeck.filter(p=>density(p)<=7);
 // Increase the amount to remember in steps. A fuller board goes back to a
 // single cue: it never asks for more pieces and more unseen moves at once.
 const lanes=[warmup,sparse];
 for(const [low,high] of [[8,14],[15,21],[22,32]]){
  const band=studyDeck.filter(p=>density(p)>=low&&density(p)<=high);
  if(band.length<5)break; // Never jump straight from a sparse board to 28 pieces.
  lanes.push(band);
 }
 let r=null,ctx=null,stage='idle',timer=null,serial=0,streak=0,peek=false,reviewBoard=false,parked=null,settingsOpen=false;
 function stop(){clearInterval(timer);timer=null;}
 function settings(){return ctx.settings();}
 function seconds(){const s=Number(settings().finishHelp);return timings[Number.isInteger(s)&&s>=0&&s<=3?s:0];}
 const recorded=()=>ctx.records().puzzles;
 function recordedPositions(puzzles){
  return [...new Set(Object.keys(puzzles).map(targetKey))];
 }
 function recordsSummary(puzzles){
  const seen=recordedPositions(puzzles);
  return {
   total:seen.filter(id=>standardById.has(id)||id.startsWith('chance-7:')).length,
   twoMoves:Object.keys(puzzles).filter(id=>longIds.has(id)).length
  };
 }
 function calibration(){
  const slot=settings().finishAdapt8;
  const level=Number.isInteger(slot?.level)?Math.min(lanes.length-1,Math.max(0,slot.level)):0;
  const history=Array.isArray(slot?.history)?slot.history.slice(-5).filter(e=>e&&standardById.has(e.key)&&['blind','help'].includes(e.kind)):[];
  return {level,history,gentle:slot?.gentle===true};
 }
 function calibrate(kind){
  if(!r||r.replay||r.counted)return;
  const key=targetKey(r.p.id);
  if(!standardById.has(key))return; // A saved game's replay is outside the training queue.
  r.counted=true;
  const c=calibration();
  const h=c.history.filter(e=>e.key!==key);
  h.push({key,kind,two:r.p.lead.length===2});
  c.history=h.slice(-5);
  const wins=c.history.filter(e=>e.kind==='blind');
  const neededHelp=c.history.slice(-3).filter(e=>e.kind==='help').length;
  c.gentle=kind==='help';
  if(neededHelp>=2){
   c.level=Math.max(0,c.level-1);c.history=[];
  }else if(wins.length>=3&&c.level<lanes.length-1&&
   (c.level!==1||!longSparse.length||wins.some(e=>e.two))){
   c.level++;c.history=[];
  }
  settings().finishAdapt8=c;ctx.saveSettings();
 }
 function visitHistory(longer=false){
  const stored=longer?settings().finishLongSeen:Array.isArray(settings().finishSeen)?settings().finishSeen:settings().finishRecent;
  return new Set((Array.isArray(stored)?stored:[]).map(targetKey));
 }
 function remember(p){
  const key=targetKey(p.id),seen=visitHistory();seen.add(key);
  settings().finishSeen=[...seen].slice(-260);
  if(longIds.has(p.id)){const longer=visitHistory(true);longer.add(key);settings().finishLongSeen=[...longer];}
  const list=Array.isArray(settings().finishRecent)?settings().finishRecent.filter(x=>targetKey(x)!==key):[];
  settings().finishRecent=[p.id,...list].slice(0,10);
  settings().finishLast={id:p.id,kind:p.kind};
  ctx.saveSettings();
 }
 function available(subset,recent,longer=false){
  const keys=new Set(recent.map(targetKey)),seen=visitHistory(longer);
  const fresh=subset.filter(p=>!seen.has(targetKey(p.id))&&!keys.has(targetKey(p.id)));
  if(fresh.length)return fresh;
  const spaced=subset.filter(p=>!keys.has(targetKey(p.id)));
  if(spaced.length){
   // Reshuffle a spent lane without erasing visits to other difficulty bands.
   const recycled=new Set(subset.map(p=>targetKey(p.id)));
   settings()[longer?'finishLongSeen':'finishSeen']=[...seen].filter(k=>!recycled.has(k));
   return spaced;
  }
  // Very small packs prefer an older visit, instead of the same puzzle twice.
  return subset.filter(p=>targetKey(p.id)!==targetKey(recent[0]))
   .sort((a,b)=>recent.indexOf(b.id)-recent.indexOf(a.id)).slice(0,2);
 }
 function choose(pool,recent){
  const prior=recent.slice(0,5).map(id=>standardById.get(targetKey(id))).filter(Boolean);
  const weights=pool.map(s=>(s.id.startsWith('real8-')?1.7:1)/(1+.31*prior.filter(x=>x.kind===s.kind).length+.56*prior.filter(x=>x.flavor===s.flavor).length));
  let draw=Math.random()*weights.reduce((n,x)=>n+x,0);
  return pool.find((_,i)=>(draw-=weights[i])<0)||pool.at(-1);
 }
 function next({replay=false}={}){
  if(replay&&r){calibrate('help');make(r.p,true);return;}
  const recent=Array.isArray(settings().finishRecent)?settings().finishRecent:settings().finishLast?.id?[settings().finishLast.id]:[];
  const c=calibration();
  const isFirst=!recent.some(id=>standardById.has(targetKey(id)));
  const tryingLonger=c.level===1&&!c.gentle&&longSparse.length&&!recent[0]?.endsWith('-line2')&&
   (!c.history.length||Math.random()<.48);
  const onePastIntro=recent.length===1&&recent[0]===authored[0].id;
  let p=isFirst?authored[0]:tryingLonger?choose(available(longSparse,recent,true),recent):null;
  if(!p){
   const availableNow=available(lanes[c.level],recent);
   const nearest=c.level>=2&&(c.gentle||!c.history.length)?availableNow.filter(p=>
    density(p)<=Math.min(...lanes[c.level].map(density))+2):[];
   const pool=nearest.length?nearest:availableNow;
   const authentic=pool.filter(s=>s.id.startsWith('real8-'));
   const useReal=authentic.length&&(onePastIntro||Math.random()<.64);
   p=choose(useReal?authentic:pool,recent);
  }
  if(!p)p=choose(available(warmup,recent),recent)||authored[0];
  remember(p);make(p,false);
 }
 function remaining(){
  return timer!==null?Math.max(0,r.until-performance.now()):r.left;
 }
 function startClock(){
  if(stage!=='study'||!r?.seconds||settingsOpen||document.hidden||timer!==null)return;
  r.until=performance.now()+r.left;const id=serial;
  timer=setInterval(()=>{
   if(stage!=='study'||serial!==id)return;
   const seconds=Math.ceil(remaining()/1000);
   if(seconds<=0){hide();return;}
   const t=document.querySelector('#finish-clock');if(t)t.textContent=seconds+' s';
  },90);
 }
 function setSettingsOpen(open){
  if(settingsOpen===!!open)return;
  settingsOpen=!!open;
  if(stage!=='study'||!r?.seconds)return;
  if(settingsOpen){r.left=remaining();stop();}else startClock();
 }
 document.addEventListener('visibilitychange',()=>{
  if(stage!=='study'||!r?.seconds)return;
  if(document.hidden){r.left=remaining();stop();}else startClock();
 });
 function make(p,replay){
  stop();const n=seconds(),basis=new P.Chess(p.preview);
  r={p,replay,board:basis,side:p.side,seconds:n,until:0,left:n*1000,
   phase:0,draft:api().make(null),notice:'',promotion:false,aided:false,counted:false,misses:0,losing:new Set(),continued:null,lines:[],reply:null,result:null};
  stage='study';peek=false;reviewBoard=false;serial++;
  ctx.draw({focus:true,keep:false});startClock();
 }
 function apply(u,label,lead=false){
  const move=r.board.move(P.parsed(u));
  r.lines.push({m:move,label,lead});
  return move;
 }
 function hide(){
  if(stage!=='study')return;
  stop();for(const u of r.p.lead)apply(u,r.p.lead.length>1?color(r.board.turn()):'Opponent',true);
  if(r.board.fen()!==r.p.fen)throw Error('Study differs from its verified position');
  stage='play';r.notice='';ctx.draw({focus:true,keep:false});
  const spoken=r.lines.map(({m})=>color(m.color)+' played '+m.san).join('. Then ');
  ctx.notify((spoken?spoken+'. ':'')+color(r.side)+' to move.');
 }
 function strongest(replies){
  const order=Object.entries(replies).map(([u,answers])=>{
   const result=r.board.move(P.parsed(u));
   const mate=typeof answers[0]==='string';
   const gain=mate?0:Math.max(...answers.map(a=>a[1]));
   r.board.undo();
   return {u,n:answers.length,gain,check:result.san.endsWith('+'),take:{q:9,r:5,b:3,n:3,p:1}[result.captured]||0};
  });
  return order.sort((a,b)=>a.gain-b.gain||a.n-b.n||Number(b.check)-Number(a.check)||b.take-a.take||a.u.localeCompare(b.u))[0]?.u;
 }
 function submit(promotion){
  const M=api(),res=M.resolve(r.board,r.draft,promotion);
  if(res.kind==='idle')return;
  if(res.kind==='ambiguous'){M.ask(r.draft,res.need);r.notice='';ctx.draw();return;}
  if(res.kind==='promotion'){r.promotion=true;ctx.draw({keep:false});document.querySelector('[data-promo="q"]')?.focus();return;}
  if(res.kind!=='move'){
   r.notice='Not a legal move. Edit it and try again.';r.promotion=false;ctx.draw();ctx.notify(r.notice);return;
  }
  const m=res.move,u=P.uci(m), first=r.phase===0;
  if(m.san.endsWith('#')||(first?Object.hasOwn(r.p.answers,u):r.continued.some(x=>(typeof x==='string'?x:x[0])===u)))play(u,false);
  else{
   r.misses++;r.losing.add(u);r.promotion=false;r.notice='Legal move, but not the winning one. Try again.';ctx.draw();ctx.notify(r.notice);
  }
 }
 function play(u,given){
  const phase=r.phase, rule=phase===0?r.p.answers[u]:null;
  const action=apply(u,'You');
  r.draft=api().make(null);r.promotion=false;r.misses=0;r.notice='';
  const replies=r.p.kind==='mate2'?rule:r.p.kind==='material'?rule?.replies:null;
  if(phase===0&&!r.board.isCheckmate()&&replies&&Object.keys(replies).length){
   const defense=strongest(replies);
   r.continued=replies[defense];r.phase=1;
   const response=apply(defense,'Opponent');r.reply=response.san;
   if(given){
    const next=r.continued[0];play(typeof next==='string'?next:next[0],true);return;
   }
   ctx.draw({focus:true,keep:false});ctx.notify('You played '+action.san+'. Opponent played '+response.san+'. Find the finish.');return;
  }
  const clean=!r.aided&&!given&&!r.replay&&(r.p.lead.length===1||longIds.has(r.p.id));
  const firstBlind=clean&&recordsSummary(recorded()).total===0;
  r.result={clean,given,firstBlind,win:r.board.isCheckmate()?'Checkmate!':'Well solved!'};
  // Keep the earned no-look solve. Three distinct losing legal attempts
  // still suggest a gentler next puzzle; mistaps and retries say nothing.
  calibrate(clean&&r.losing.size<3?'blind':'help');
  if(clean){
   const old=recorded()[r.p.id]??-1,level=timings.indexOf(r.seconds);
   if(old<level){recorded()[r.p.id]=level;ctx.saveRecords();}
   streak++;
  }else streak=0;
  stage='result';peek=false;reviewBoard=false;ctx.draw({focus:true,keep:false});
  ctx.notify(given?'Solution shown.':clean?'Solved without looking.':'Solved with help.');
 }
 const lastSAN=()=>r.lines.at(-1);
 function sanTrail(){
  const moves=r.lines.map(x=>'<li><span>'+V.esc(x.label)+'</span><b>'+V.esc(x.m.san)+'</b></li>');
  return moves.length?'<ol class="move-list finish-line" aria-label="Played moves">'+moves.join('')+'</ol>':'';
 }
 function peekHTML(){
  return V.dialog('Current position','<p class="minor">Looking makes this a practice solve.</p>'+
   V.board(r.board,{side:r.side,id:'finish-peek-board'})+V.b('Hide board','finish-hide-peek','primary wide'));
 }
 function reviewHTML(){
  return V.dialog('Review position',sanTrail()+
   (reviewBoard?V.board(r.board,{side:r.side,id:'finish-peek-board'}):'')+
   '<div class="action-row spaced">'+V.b(reviewBoard?'Hide final board':'Show final board','finish-show-result','outline')+
   V.b('Done','finish-hide-peek','flat')+'</div>');
 }
 function resultView(){
  const {clean,given,firstBlind,win}=r.result;
  const animate=!given&&!r.result.presented;
  r.result.presented=true;
  const label=given?'Solution shown':win;
  const evidence=clean?firstBlind?'Your first blind solve':streak>=2?streak+' blind solves in a row':
   r.p.lead.length===2?'Two hidden moves, no help':'Solved without looking':given?'Ready when you are':'Solved with help';
  const mark=given?
   '<path d="M9 12h14M9 17h10M9 22h6"/><path d="M7 5h18a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>':
   '<path d="m9 16 5 5 9-10"/>';
  return '<section class="tactic-result finish-celebrate" data-result="'+(given?'shown':clean?'blind':'help')+'">'+
   '<div class="finish-emblem'+(animate?' is-new':'')+'" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2">'+mark+'</svg></div>'+
   '<h1 tabindex="-1">'+label+'</h1><p>'+evidence+'</p></section>'+
   V.b('Next puzzle','finish-next','primary wide finish-next')+
   '<div class="finish-review-action">'+V.b('Review','finish-review','flat finish-review','aria-haspopup="dialog"')+'</div>'+
   (peek?reviewHTML():'');
 }
 function view(calling){
  ctx=calling;
  if(stage==='idle'||!r)return '';
  if(stage==='study'){
   const left=r.seconds?Math.max(1,Math.ceil(remaining()/1000)):0;
   return '<div class="match-head"><div><p class="eyebrow">You’ll play '+color(r.side)+'</p><h1 tabindex="-1">Study the board</h1></div>'+
    (left?'<strong id="finish-clock" role="timer" aria-live="off">'+left+' s</strong>':'')+'</div>'+
    '<p class="minor compact">'+(r.replay?'Revisit the starting position, then follow the hidden play again. This is practice.':r.p.lead.length===2?'After you hide the board, picture two moves before choosing yours.':r.p.lead.length===1?'Once the board hides, picture '+color(r.side==='w'?'b':'w')+'’s move and find your reply.':'Study the position, then hide the board and find the best move.')+'</p>'+
    '<div class="finish-field">'+V.board(r.board,{side:r.side})+'</div>'+
    '<div class="action-row spaced">'+V.b('Hide board','finish-study-done','primary wide')+V.b('Skip','finish-next','flat')+'</div>';
  }
  if(stage==='result')return resultView();
  const previous=lastSAN();
  const recent=r.p.lead.length===2&&r.phase===0?
   '<ol class="move-list finish-line finish-cue" aria-label="Moves to picture">'+r.lines.map(({m},i)=>'<li><span>'+(i+1)+'. '+color(m.color)+'</span><b class="san">'+V.esc(m.san)+'</b></li>').join('')+'</ol>':
   previous?'<p class="minor compact finish-cue"><b>'+color(previous.m.color)+' played:</b> <span class="san">'+V.esc(previous.m.san)+'</span></p>':'';
  return '<div class="match-head"><div><p class="eyebrow">'+color(r.side)+' to move</p><h1 tabindex="-1">'+(r.phase?'Find the finish':'Find the best move')+'</h1></div>'+
    V.b('Show board','finish-peek','chip','aria-label="Show current position"')+'</div>'+
    recent+
    (r.replay||r.aided?'<p class="minor compact">Practice round · no blind credit</p>':'')+
    api().render(r.draft,{notice:r.notice,promotion:r.promotion})+
    '<div class="action-row spaced">'+V.b('Skip','finish-next','flat')+(r.notice||r.misses?V.b('Study it again','finish-replay','chip'):'')+(r.misses>=3?V.b('Show answer','finish-answer','outline'):'')+'</div>'+
    (peek?peekHTML():'');
 }
 function showAnswer(){
  let u;
  if(r.phase){const m=r.continued[0];u=typeof m==='string'?m:m[0];}
  else u=Object.keys(r.p.answers)[0];
  if(u)play(u,true);
 }
 function compose(act,value){
  if(act==='cancel'){r.promotion=false;ctx.draw();return;}
  if(r.promotion)return;
  if(act==='submit'){submit();return;}
  if(api().input(r.draft,act,value)){r.notice='';ctx.draw();}
 }
 function click(b,calling){
  ctx=calling;
  const a=b.dataset.click;
  if(a==='finish-study-done'){hide();return;}
  if(a==='finish-next'){
   if(stage!=='result'){calibrate('help');streak=0;}
   next();return;
  }
  if(a==='finish-replay'&&stage==='play'){streak=0;next({replay:true});return;}
  if(a==='finish-hide-peek'||a==='finish-hide'){
   peek=false;reviewBoard=false;ctx.draw({focus:stage!=='result',keep:false});
   if(stage==='result')document.querySelector('[data-click="finish-review"]')?.focus();
   return;
  }
  if(a==='finish-peek'&&stage==='play'){r.aided=true;peek=true;ctx.draw({keep:false});ctx.notify('Board shown. This is a practice round.');return;}
  if(a==='finish-review'&&stage==='result'){peek=true;reviewBoard=false;ctx.draw({keep:false});return;}
  if(a==='finish-show-result'&&stage==='result'&&peek){
   reviewBoard=!reviewBoard;ctx.draw({keep:false});
   document.querySelector('[data-click="finish-show-result"]')?.focus();
   return;
  }
  if(stage!=='play'||peek)return;
  if(a==='finish-answer'){showAnswer();return;}
  if(b.dataset.promo){submit(b.dataset.promo);return;}
  if(b.dataset.compose)compose(b.dataset.compose,b.dataset.value);
 }
 function keys(e,calling){
  ctx=calling;const key=e.key.toLowerCase();
  if(peek){if(key==='escape'){e.preventDefault();click({dataset:{click:'finish-hide'}},calling);}return;}
  if(stage!=='play')return;
  if(r.promotion&&'qrbn'.includes(key)&&key.length===1){e.preventDefault();submit(key);return;}
  if(r.promotion&&key==='escape'){e.preventDefault();compose('cancel');return;}
  if(key==='p'){e.preventDefault();click({dataset:{click:'finish-peek'}},calling);return;}
  if(key==='enter'&&!document.activeElement?.closest('button')){e.preventDefault();submit();return;}
  if(key==='backspace'||key==='escape'){e.preventDefault();compose(key==='escape'?'clear':'back');return;}
  if(key.length===1&&'abcdefgh12345678'.includes(key)){e.preventDefault();compose('char',key);}
 }
 function scan(game,host){
  if(Array.isArray(game.chances))return;
  const candidates=game.turns.slice(-6).reverse(), keep=[];
  let i=0;
  const nextTurn=()=>{
   if(i<candidates.length&&keep.length<3){
    const t=candidates[i++],ply=t.ply;
    try{
     const list=game.moves.slice(0,ply);
     if(!list.length){setTimeout(nextTurn,22);return;}
     const board=P.replay(list),given=game.moves[ply],scores=A.tactical(board);
     const ans=Object.entries(scores).filter(([u,s])=>u!==given&&s>=200&&s-(scores[given]??s)>=200).sort((a,b)=>b[1]-a[1]);
     if(ans.length)keep.push({id:'chance-'+game.id+'-'+ply,kind:'material',label:'Move '+(1+Math.floor(ply/2)),moves:list,validated:ans.map(x=>x[0])});
    }catch(_){}
    setTimeout(nextTurn,22);
   }else host.updateChances(game,keep.slice(0,3));
  };
  setTimeout(nextTurn,25);
 }
 function chances(game){
  if(!game.chances)return '<p class="minor">Checking your recent moves for missed chances…</p>';
  if(!game.chances.length)return '<p class="minor">No clear winning chances found in your recent moves.</p>';
  return '<section class="settings-block"><h2>Your chances</h2>'+game.chances.map(x=>'<p>Missed chance at '+V.esc(x.label.toLowerCase())+' '+V.b('Try it blind','chance:'+x.id,'flat','aria-label="Try '+V.esc(x.label.toLowerCase())+' blind"')+'</p>').join('')+'</section>';
 }
 function openChance(id,host){
  ctx=host;
  const own=ctx.history().flatMap(x=>x.chances||[]).find(x=>x.id===id);
  if(!own?.moves?.length){next();return;}
  const board=P.replay(own.moves),preview=own.moves.length?P.replay(own.moves.slice(0,-1)).fen():board.fen();
  const answers=Object.fromEntries(Object.entries(A.tactical(board)).filter(([_u,s])=>s>=200).map(([u])=>[u,{gain:0,replies:null}]));
  const id7='chance-7:'+own.id;
  if(!Object.keys(answers).length){next();return;}
  make({id:id7,kind:'material',side:board.turn(),rank:2,preview,fen:board.fen(),lead:own.moves.slice(-1),answers},false);
 }
 function enter(calling,id){
  ctx=calling;settingsOpen=false;window.scrollTo(0,0);
  if(id){parked=null;streak=0;openChance(id,ctx);return;}
  if(parked){
   const saved=parked;parked=null;r=saved.round;stage=saved.stage;streak=saved.streak;peek=false;
   if(stage==='study')r.left=saved.left;
   ctx.draw({focus:true,keep:false});startClock();return;
  }
  streak=0;next();
 }
 function leave(){
  // Don't reserve a merely opened study. Once the player has started it,
  // re-entry in this tab should preserve their mental position and draft.
  parked=r&&(stage==='play'||(stage==='study'&&r.replay))?
   {round:r,stage,streak,left:stage==='study'?remaining():0}:null;
  stop();peek=false;reviewBoard=false;settingsOpen=false;stage='idle';r=null;
 }
 return {view,click,keys,scan,chances,openChance,leave,enter,recordsSummary,setSettingsOpen,hasPaused:()=>parked!==null,clearPaused:()=>{parked=null;}};
})();
