const BIM_RUN=(function(){
  const V=BIM_VIEW,K=BIM_PAD,P=BIM_PLAY;
  const c={side:'w',pieces:'on',mode:'find'};
  let round=null,stage='idle',timer=null,feedbackTimer=null,focus=null,ctx=null,hiddenAbort=false;
  const now=()=>performance.now();
  const describe=()=>[c.side==='w'?'White side':'Black side',c.mode==='find'?'Find squares':'Name squares'].join(' · ');
  const key=()=>[c.side,c.pieces,c.mode].join('·');
  const next=(previous,rand=Math.random)=>{const a=V.cells.filter(s=>s!==previous);return a[Math.floor(rand()*a.length)];};
  const ctxRun=()=>ctx.records().run;
  const sampleWeak=()=>{
    const stored=ctx.records().weak[key()]||[];
    return stored.length?stored.filter(s=>V.cells.includes(s)).slice(0,12):['e4','d4','c3','f3','e5'];
  };
  const stop=()=>{clearInterval(timer);clearTimeout(feedbackTimer);timer=feedbackTimer=null;};
  function enter(calling){
    ctx=calling;c.mode=ctx.settings().runMode==='name'?'name':'find';
    window.scrollTo(0,0);begin(false);
  }
  function begin(practice,items=null){
    stop(); const s=now();
    if(!practice){
      c.pieces=ctx.settings().runPieces==='off'?'off':'on';
      const side=ctx.settings().runSide;if(side==='w'||side==='b')c.side=side;
      else c.side=Math.random()<0.5?'w':'b';
    }
    let seq=[];
    if(practice){
      for(let i=0;i<3;i++){
        const deck=[...(items||sampleWeak())];
        for(let x=deck.length-1;x>0;x--){const j=Math.floor(Math.random()*(x+1));[deck[x],deck[j]]=[deck[j],deck[x]];}
        if(deck.length>1&&deck[0]===seq.at(-1))[deck[0],deck[1]]=[deck[1],deck[0]];
        seq.push(...deck);
      }
    }
    round={practice,seq,idx:0,first:0,missed:false,hits:0,streak:0,wrong:{},times:{},start:s,end:s+30000,last:s,target:practice?seq[0]:next(null),pad:K.make(1),flash:null,ready:true,feedback:''};
    stage='active';focus=c.side==='b'?'h1':'a8';ctx.draw({focus:true,keep:false});ctx.notify(prompt());if(!practice)timer=setInterval(tick,90);
  }
  function prompt(){return c.mode==='find'?'Find '+round.target+'.':'Name the highlighted square.';}
  function tick(){
    if(stage!=='active'||round.practice)return;
    const seconds=Math.max(0,Math.ceil((round.end-now())/1000));if(seconds===0){complete();return;}
    const el=document.querySelector('#run-clock');
    if(el){el.textContent=seconds;el.parentElement.classList.toggle('final-seconds',seconds<=5);const fill=document.querySelector('.time-fill');if(fill)fill.style.transform='scaleX('+Math.max(0,(round.end-now())/30000)+')';}
  }
  function complete(){
    stop();
    if(round.practice){stage='practice-done';ctx.draw({focus:true});return;}
    const old=ctxRun()[key()]||{best:0,recent:[]},previous=old.best||0;
    round.best=previous;round.won=round.hits>previous;round.tied=round.hits===previous&&previous>0;
    const recent=[...(Array.isArray(old.recent)?old.recent:[]),round.hits].slice(-10);
    ctxRun()[key()]={best:Math.max(old.best||0,round.hits),recent};
    const slower=Object.entries(round.times).sort((a,b)=>b[1]-a[1]).slice(0,3),mid=Object.keys(round.wrong);
    round.slower=slower;round.weak=[...new Set([...mid,...slower.map(x=>x[0])])];
    ctx.records().weak[key()]=round.weak;ctx.saveRecords();
    stage='done';ctx.draw({focus:true});ctx.notify((round.won?'New personal best. ':'Time. ')+round.hits+' correct.');
  }
  function abort(hidden=false){
    if(stage!=='active')return;
    stop();hiddenAbort=hidden;stage='abort';ctx?.draw({focus:true});
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&stage==='active'&&!round.practice&&ctx?.mode()==='run')abort(true);});
  function action(s){
    if(!round||stage!=='active'||!round.ready)return;
    if(!round.practice&&now()>=round.end){complete();return;}
    if(s===round.target){
      round.hits++; round.streak++;if(!round.missed)round.first++;
      if(!round.practice)round.times[s]=Math.max(round.times[s]||0,now()-round.last);
      round.missed=false;round.last=now();round.pad=K.make(1);round.feedback='';
      if(round.practice&&++round.idx===round.seq.length){complete();return;}
      round.target=round.practice?round.seq[round.idx]:next(s);
      round.flash={kind:'right',s};ctx.draw();ctx.notify(prompt());
      clearTimeout(feedbackTimer);
      feedbackTimer=setTimeout(()=>{
        if(stage==='active'&&round.flash?.kind==='right'&&round.flash.s===s){round.flash=null;ctx.draw();}
      },150);
    }else{
      round.streak=0;round.missed=true;round.wrong[round.target]=(round.wrong[round.target]||0)+1;
      round.flash={kind:'wrong',s};round.feedback=c.mode==='name'?'✗ Try that same square again.':'';
      if(c.mode==='name'){round.ready=false;round.pad=K.make(1);}
      ctx.draw();ctx.notify('Try again. '+prompt());
      clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{if(stage==='active'){round.flash=null;round.ready=true;round.feedback='';ctx.draw();}},300);
    }
  }
  function spark(values){
    if(!values||values.length<2)return '';
    const h=Math.max(5,...values.map(v=>Math.max(0,v))),p=values.map((v,i)=>(values.length===1?50:4+i*92/(values.length-1))+','+(28-24*v/h));
    return '<svg class="spark-run" role="img" aria-label="Scores for your recent runs" viewBox="0 0 100 32"><polyline points="'+p.join(' ')+'" fill="none" stroke="currentColor" stroke-width="2"/>'+p.map(s=>{const [x,y]=s.split(',');return '<circle cx="'+x+'" cy="'+y+'" r="2.1" fill="currentColor"/>';}).join('')+'</svg>';
  }
  function view(calling){
    ctx=calling;
    if(stage==='idle')return '';
    if(stage==='abort')return V.sec(hiddenAbort?'Round paused':'Round stopped',hiddenAbort?'The timer stopped when you left. Start a fresh round whenever you’re ready.':'This round was not saved.')+
      V.b('Start a round','run-start','primary wide');
    if(stage==='practice-done')return V.sec('Practice complete',round.seq.length+' squares found.')+V.b('Run 30 seconds','run-start','primary wide');
    if(stage==='done'){
      const old=ctxRun()[key()], change=round.hits-round.best;
      const notes=round.won?(round.best?'+'+change+' over your best':'Your first record') :round.tied?'You matched your best':'Personal best: '+old.best;
      return '<section class="result-card '+(round.won?'victory':'')+'">'+(round.won?'<div class="burst" aria-hidden="true">'+Array.from({length:12},(_,i)=>'<i style="--ray:'+i+'"></i>').join('')+'</div>':'')+
      '<p class="eyebrow">'+(round.won?'PERSONAL BEST':'ROUND COMPLETE')+'</p><h1 tabindex="-1">'+round.hits+'</h1><p class="result-unit">'+(round.hits===1?'square':'squares')+'</p><p class="result-note">'+notes+'</p><p class="result-side">'+describe()+'</p></section>'+
      V.b('Run again','run-start','primary wide')+
      '<div class="action-row spaced">'+V.b('Switch to '+(c.mode==='find'?'Name':'Find'),'run-mode','chip')+
       (round.weak.length?V.b('Practice squares','run-practice','flat'):'')+'</div>';
    }
    const s=Math.max(0,Math.ceil((round.end-now())/1000)), board=c.pieces==='on'?new P.Chess():null,find=c.mode==='find', r=round;
    const flash=r.flash?.kind==='right', streak=r.streak>=3, prior=ctxRun()[key()]?.best||0, passed=!r.practice&&prior>0&&r.hits>prior;
    return '<div class="run-head"><div><p class="eyebrow">'+(r.practice?'UNTIMED PRACTICE':c.side==='w'?'WHITE SIDE':'BLACK SIDE')+'</p>'+
      '<h1 tabindex="-1">'+(find?'Find <strong>'+V.esc(r.target)+'</strong>':'Name this square')+'</h1></div>'+
      '<div class="run-time '+(s<=5?'final-seconds':'')+'">'+(r.practice?'<b>'+r.hits+'/'+r.seq.length+'</b>':'<b id="run-clock">'+s+'</b><small>s</small>')+'</div></div>'+
      (!r.practice?'<div class="time-track" aria-hidden="true"><i class="time-fill" style="transform:scaleX('+Math.max(0,(r.end-now())/30000)+')"></i></div>':'')+
      '<div class="run-field">'+V.board(board,{labels:false,side:c.side,play:find,focus,quiet:true,hi:find?null:r.target,bad:r.flash?.kind==='wrong'?r.flash.s:null,good:flash?r.flash.s:null})+'</div>'+
        '<div class="run-foot"><span class="run-hits '+(flash?'on-hit':'')+'"><b>'+r.hits+'</b> correct</span><span class="run-streak '+(streak?'streak-on':'')+'">'+(r.missed?'Try again':passed?'★ Best beaten':streak?'★ '+r.streak+' in a row':'')+'</span>'+V.b('New '+(find?'Name':'Find')+' round','run-mode','chip')+'</div>'+(!find?K.render(r.pad,{notice:r.feedback}):'');
  }
  function click(b,calling){
    ctx=calling;const a=b.dataset.click;
    if(a==='run-mode'){
      c.mode=c.mode==='find'?'name':'find';ctx.settings().runMode=c.mode;ctx.saveSettings();begin(false);return;
    }
    if(a==='run-start'){begin(false);return;}
    if(a==='run-practice'){begin(true,stage==='done'&&round.weak.length?round.weak:null);return;}
    if(b.dataset.square&&stage==='active'&&c.mode==='find'){focus=b.dataset.square;action(focus);return;}
    if(b.dataset.pad&&stage==='active'&&c.mode==='name')keysName(b.dataset.pad);
  }
  function keysName(k){
    if(!round.ready)return;
    if(k==='back')K.back(round.pad);
    else if(k==='clear')round.pad=K.make(1);
    else if(k==='slot0')round.pad.active=0;
    else if(K.enter(round.pad,k)){
      const s=K.str(round.pad.slots[0]);if(s){action(s);return;}
    }
    ctx.draw();
  }
  function keys(e,calling){
    if(stage!=='active')return;ctx=calling;const key=e.key.toLowerCase();
    if(c.mode==='name'){
      if(key.length===1&&'abcdefgh12345678'.includes(key)){e.preventDefault();keysName(key);}
      if(key==='backspace'||key==='escape'){e.preventDefault();keysName(key==='backspace'?'back':'clear');}
      return;
    }
    if(!document.activeElement?.dataset.square)return;
    const corr={arrowdown:8,arrowup:-8,arrowleft:-1,arrowright:1}[key];if(!corr)return;
    e.preventDefault();const arr=c.side==='b'?V.cells.slice().reverse():V.cells,i=arr.indexOf(focus),j=i+corr;
    if(j<0||j>63||(corr===-1&&i%8===0)||(corr===1&&i%8===7))return;
    const before=document.activeElement,after=document.querySelector('[data-square="'+arr[j]+'"]');
    if(after){focus=arr[j];before.tabIndex=-1;after.tabIndex=0;after.focus();}
  }
  function leave(){if(stage==='active'){stop();stage='idle';}}
  return {view,click,keys,leave,next,enter};
})();
