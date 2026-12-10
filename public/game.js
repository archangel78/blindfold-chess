(function(){
  'use strict';
  const V=BIM_VIEW,P=BIM_PLAY,K=BIM_PAD,S=BIM_STORE,M=BIM_MOVE;
  const $=s=>document.querySelector(s), app=$('#main'), a11y=$('#live');
  let g=null,chess=null,moves=[],pad=K.make(2),entry=M.make(),mode='home',sheet=null,phaseAt=performance.now(),notice='',promote=false,waiting=null,recovered=false,boardFocus=null,finalBoardOpen=false;
  const freshSettings=()=>({v:5,side:'w',help:'board',playBoard:'board',runSide:'random',runPieces:'on',runMode:'find',finishHelp:0,finishClockOptIn:false});
  let settings={...freshSettings(),...S.read('settings',{})};
  // Require a deliberate opt-in in this version. Inherited clock values
  // cannot silently shorten a returning player's first study.
  if(settings.finishClockOptIn!==true||![1,2,3].includes(settings.finishHelp))settings.finishHelp=0;
  const boardViews=[['board','Board'],['empty','Empty board'],['hidden','Hidden']];
  const playAid={board:'board',empty:'moves',hidden:'last'};
  const validBoard=v=>Object.hasOwn(playAid,v);
  const oldBoard=h=>h==='board'?'board':'hidden';
  settings.playBoard=validBoard(settings.playBoard)?settings.playBoard:oldBoard(settings.help);
  settings.help=playAid[settings.playBoard];
  let games=S.read('games',{v:5,items:[]});if(!Array.isArray(games?.items))games={v:5,items:[]};
  let records=S.read('records',{v:5,play:{count:0,blind:0,best:{moves:0,last:0}},run:{},weak:{},puzzles:{}});
  if(!records?.play||!records?.run||!records?.weak||!records?.puzzles)records={v:5,play:{count:0,blind:0,best:{moves:0,last:0}},run:{},weak:{},puzzles:{}};
  const notify=text=>{a11y.textContent=text;};
  const saveGame=()=>S.write('active',g), saveRecords=()=>S.write('records',records),saveSettings=()=>S.write('settings',settings);
  const flip=c=>c==='w'?'b':'w';
  const rng=()=>Math.floor(Math.random()*4294967296)>>>0;
  const now=()=>Math.floor(Date.now());
  function pending(){
    if(chess.turn()!==g.side||g.result)return;
    if(!g.pending){
      g.pending={...P.freshTurn(g.help),boardMode:g.boardMode,mixedBoard:!!g.nextMixedBoard};
      delete g.nextMixedBoard;
    }
  }
  const PROGRESS_MIN=3;
  function activeProgress(){
    const best={empty:0,hidden:0};
    let lastMode=null,lastPly=-2,streak=0;
    for(const turn of g.turns){
      const view=turn.boardMode;
      if(!Object.hasOwn(best,view)||playAid[view]!==turn.help||turn.mixedBoard||P.aided(turn)){
        streak=0;lastMode=null;lastPly=turn.ply;continue;
      }
      streak=view===lastMode&&turn.ply===lastPly+2?streak+1:1;
      best[view]=Math.max(best[view],streak);lastMode=view;lastPly=turn.ply;
    }
    const pendingStopped=g.pending&&(g.pending.mixedBoard||P.aided(g.pending));
    const latest=g.moves.length-((g.moves.length%2)===(g.side==='w'?0:1)?2:1);
    return {best,current:lastMode===g.boardMode&&lastPly===latest&&!pendingStopped&&!g.nextMixedBoard?streak:0};
  }
  function activeBest(){
    const best=activeProgress().best;
    const earned=[['empty','on Empty board'],['hidden','in Hidden']]
      .filter(([view])=>best[view]>=PROGRESS_MIN).map(([view,label])=>best[view]+' '+label);
    return earned.length?'<p class="minor play-progress-best">Best this game without looking: '+earned.join(' · ')+'</p>':'';
  }
  function resetEntry(){pad=K.make(2);entry=M.make();notice='';promote=false;boardFocus=null;}
  function begin(choice,boardMode){
    clearTimeout(waiting);waiting=null;
    const view=validBoard(boardMode)?boardMode:settings.playBoard;
    const id=rng(),side=choice==='random'?(id&1?'w':'b'):choice;g={v:5,id:now().toString(36)+'-'+id.toString(36),seed:id,side,boardMode:view,help:playAid[view],createdAt:now(),moves:[],turns:[],result:null,pending:null};
    chess=new P.Chess();moves=[];resetEntry();phaseAt=performance.now();sheet=null;recovered=false;finalBoardOpen=false;
    pending();saveGame();
    if(chess.turn()!==g.side)wait();
  }
  function restore(){
    if(!S.raw('active'))return;
    try{
      const value=S.read('active',null);
      if(value?.v!==5||!Array.isArray(value.moves)||value.moves.length>1500||!Array.isArray(value.turns)||!P.help.includes(value.help)||!['b','w'].includes(value.side)||typeof value.seed!=='number')throw Error('Invalid game');
      chess=P.replay(value.moves);g=value;moves=chess.history({verbose:true});
      if(g.pending&&(!P.help.includes(g.pending.help)||['peeks','looks','movesLooks','illegal'].some(k=>!Number.isInteger(g.pending[k])||g.pending[k]<0)))throw Error('Invalid pending turn');
      if(g.turns.some(x=>!P.help.includes(x?.help)||!Number.isInteger(x.ply)))throw Error('Invalid records');
      const legacy=!validBoard(g.boardMode), previous=g.help;
      g.boardMode=legacy?oldBoard(previous):g.boardMode;
      g.help=playAid[g.boardMode];
      if(g.pending){
        // Legacy Moves/Glance showed extra information; migration cannot make
        // their pending turn clean. New empty-grid saves have an explicit view.
        if((legacy&&['moves','glance'].includes(previous))||g.help==='board')g.pending.seen=true;
        g.pending.help=g.help;
      }
      if(g.result){g.summary??=P.stats(g.turns,g.result);if(legacy||previous!==g.help)saveGame();return;}
      if(chess.turn()===g.side)pending();
      else wait();
      if(legacy||previous!==g.help)saveGame();
    }catch(_){S.broken();g=null;recovered=true;}
  }
  function focusKey(){
    const old=document.activeElement;
    if(!old||!app.contains(old))return '';
    for(const key of ['compose','pad','promo','click','square'])if(old.dataset[key]!==undefined)return '[data-'+key+'="'+old.dataset[key]+'"]'+(old.dataset.value!==undefined?'[data-value="'+old.dataset.value+'"]':'');
    return '';
  }
  function draw({focus=false,keep=true}={}){
    const selected=keep?focusKey():'', priorDialog=app.querySelector('dialog[open]');
    if(priorDialog)priorDialog.close();
    app.dataset.screen=mode;
    app.innerHTML=mode==='home'?home():mode==='play'?play():mode==='settings'?progressView():BIM_DRILLS.view(mode,ctx)+drillSettings();
    setNav();
    const modal=app.querySelector('dialog');
    if(modal){
      modal.showModal();
      if(selected)modal.querySelector(selected)?.focus({preventScroll:true});
      modal.addEventListener('cancel',e=>{
        e.preventDefault();
        if(sheet?.type==='drill-settings'){closeModeSettings();return;}
        if(mode==='finish'){BIM_DRILLS.click(mode,{dataset:{click:'finish-hide'}},ctx);return;}
        sheet=null;draw({focus:true});
      });
    }
    else if(focus)app.querySelector('h1')?.focus({preventScroll:true});
    else if(selected)app.querySelector(selected)?.focus({preventScroll:true});
    for(const list of app.querySelectorAll('.move-list'))if(!list.matches(':focus'))list.scrollTop=list.scrollHeight;
  }
  function setNav(){
    const prev=history.state?.inside;
    const title={play:'Play a game',run:'Square Run',finish:'Blind Finish',settings:'Progress'}[mode];
    const gearLabels={play:'Play settings',run:'Square Run settings',finish:'Blind Finish settings'};
    $('#toolbar').innerHTML=mode==='home'
      ?'<span class="brand"><i class="brand-checker" aria-hidden="true"></i> Board in Mind</span><button type="button" data-route="settings" class="progress-link">Progress</button>'
      :'<button type="button" data-route="back" class="back-button" aria-label="'+(prev&&prev!=='home'?'Back to previous screen':'Back to games')+'">'+V.icon('back')+'<span>'+(prev&&prev!=='home'?'Back':'Games')+'</span></button><span class="toolbar-name">'+title+'</span>'+
       (gearLabels[mode]?'<button type="button" data-click="game-tools" class="icon-btn toolbar-gear" aria-label="'+gearLabels[mode]+'" aria-haspopup="dialog">'+V.icon('gear')+'</button>':'<span aria-hidden="true" class="toolbar-spacer"></span>');
  }
  function home(){
    const games=[
      ['play','Play a game',g?.moves.length&&!g.result?'Game in progress · '+(g.side==='w'?'White':'Black')+' · Move '+chess.moveNumber():'Play the computer with or without the board.'],
      ['run','Square Run','Find squares in 30 seconds. Beat your best.'],
      ['finish','Blind Finish',BIM_FINISH.hasPaused()?'Position in progress · pick up where you left off':'Study a position. Make the move from memory.']
    ];
    return '<div class="picker"><section class="cover"><div class="cover-art" aria-hidden="true">'+V.glyph('play')+'</div><h1 tabindex="-1">Pick a game</h1><p>Practice seeing the board without looking.</p></section>'+
      '<section class="pick-list" aria-label="Choose a game">'+games.map(([k,t,d])=>'<button type="button" class="pick-item game-'+k+'" data-route="'+k+'"><span class="pick-icon">'+V.glyph(k)+'</span><span><strong>'+V.esc(t)+'</strong><small>'+V.esc(d)+'</small></span>'+V.icon('next')+'</button>').join('')+'</section></div>';
  }
  function play(){
    if(g.result)return summary();
    const own=chess.turn()===g.side,visible=g.boardMode==='board',empty=g.boardMode==='empty';
    const bot=moves.findLast(m=>m.color!==g.side),current=moves.at(-1);
    const msg=!own?'Computer thinking…':chess.isCheck()?'You’re in check':'Your move';
    const streak=visible?0:activeProgress().current;
    const cue=streak>=PROGRESS_MIN?' <span class="play-progress">· <strong>'+streak+'</strong> moves without looking</span>':'';
    const position=visible?V.board(chess,{side:g.side,move:own&&!promote,focus:boardFocus,from:K.str(pad.slots[0]),lastFrom:current?.from,lastTo:current?.to}):
      empty?'<section class="play-empty" aria-label="Empty board for entering moves">'+V.board(null,{side:g.side,move:own&&!promote,focus:boardFocus,hi:entry.ask?null:M.square(entry.dest)})+'</section>':'';
    const input=visible?(promote?K.render(pad,{promotion:true}):
      '<div class="board-caption" role="status">'+V.esc(notice||(!own?'You’re playing against the computer.':K.str(pad.slots[0])?'Tap its destination.':'Tap a piece, then its destination.'))+'</div>'):
      M.render(entry,{grid:empty,locked:!own,notice,promotion:promote});
    return '<div class="match-head"><div><p class="eyebrow">'+(g.side==='w'?'WHITE':'BLACK')+' · MOVE '+chess.moveNumber()+'</p><h1 tabindex="-1">'+msg+'</h1>'+
      (own&&bot?'<p class="last-cue">Computer: <b class="san">'+V.esc(bot.san)+'</b>'+cue+'</p>':'')+'</div></div>'+
      '<div class="play-board-options">'+V.segmented('Board view',boardViews,g.boardMode,'board-mode',promote)+'</div>'+position+
      (recovered?'<p class="minor">Your previous game couldn’t be restored.</p>':'')+input+playSheet();
  }
  function wait(){
    const id=g.id;
    clearTimeout(waiting);
    waiting=setTimeout(()=>{
      if(g.id!==id||g.result||chess.turn()===g.side)return;
      const u=BIM_AI.botMove(chess.fen(),g.moves,g.seed);
      if(!u){const outcome=P.end(chess);if(outcome)finish(outcome);return;}
      const m=chess.move(P.parsed(u));g.moves.push(P.uci(m));moves.push(m);phaseAt=performance.now();
      const result=P.end(chess);if(result){finish(result);return;}
      pending();saveGame();if(mode==='play'){notify(V.moveText(m,'Bot'));draw();}
    },500);
  }
  function commitMove(chosen){
    pending();
    const t={...g.pending,boardMode:g.boardMode,help:g.help,ply:g.moves.length,ms:Math.max(0,Math.round(performance.now()-phaseAt))};delete t.hidden;
    const m2=chess.move(P.parsed(P.uci(chosen)));
    g.turns.push(t);g.pending=null;g.moves.push(P.uci(m2));moves.push(m2);resetEntry();
    notify(V.moveText(m2,'You'));const r=P.end(chess);if(r){finish(r);return;}saveGame();draw({focus:true});wait();
  }
  function submitBoard(promotion){
    if(chess.turn()!==g.side||g.result)return;
    const [from,to]=pad.slots.map(K.str);if(!from||!to||from===to)return;
    const m=P.match(chess,from,to);
    if(!m.length){pending();g.pending.illegal++;saveGame();pad.active=1;notice='Not a legal move. Choose another square.';notify(notice);draw();return;}
    if(m[0].promotion&&!promotion){promote=true;draw({keep:false});app.querySelector('[data-promo="q"]')?.focus();return;}
    const chosen=promotion?m.find(x=>x.promotion===promotion):m[0];if(chosen)commitMove(chosen);
  }
  function submitEntry(promotion){
    if(chess.turn()!==g.side||g.result)return;
    const decision=M.resolve(chess,entry,promotion);
    if(decision.kind==='idle')return;
    if(decision.kind==='illegal'){
      pending();g.pending.illegal++;saveGame();promote=false;
      notice=entry.ask?'That start doesn’t match. Edit the move or try another.':'Not a legal move. Edit the piece or destination.';
      notify(notice);draw();return;
    }
    if(decision.kind==='ambiguous'){
      M.ask(entry,decision.need);notice='';draw({keep:false});
      notify(decision.need==='square'?'Choose the starting square.':'Choose the starting '+decision.need+'.');
      app.querySelector('[data-compose="char"]')?.focus();return;
    }
    if(decision.kind==='promotion'){promote=true;draw({keep:false});app.querySelector('[data-promo="q"]')?.focus();return;}
    commitMove(decision.move);
  }
  const submit=promotion=>g.boardMode==='board'?submitBoard(promotion):submitEntry(promotion);
  function changeBoard(view){
    if(!validBoard(view)||g.result||view===g.boardMode||promote)return;
    const own=chess.turn()===g.side,wasVisible=g.boardMode==='board';
    if(own)pending();
    g.boardMode=view;g.help=playAid[view];
    if(own){
      if(view==='board'&&!wasVisible){g.pending.looks++;g.pending.seen=true;}
      g.pending.mixedBoard=true;
      g.pending.help=g.help;
    }else g.nextMixedBoard=true;
    if(view==='board'||wasVisible)resetEntry();
    settings.playBoard=view;settings.help=g.help;saveSettings();saveGame();draw();
  }
  function useAid(kind){
    if(!g.result&&chess.turn()===g.side){pending();g.pending[kind]+=1;saveGame();}
  }
  function composeAction(key,value){
    if(chess.turn()!==g.side||g.result)return;
    if(key==='cancel'&&promote){promote=false;draw();return;}
    if(promote)return;
    if(key==='submit'){submitEntry();return;}
    if(M.input(entry,key,value)){notice='';draw();}
  }
  function padAction(key){
    if(chess.turn()!==g.side||g.result)return;
    if(key==='cancel'){promote=false;draw();return;}
    if(promote)return;
    if(key==='submit'){submitBoard();return;}
    if(key==='clear')pad=K.make(2);
    else if(key==='back')K.back(pad);
    else if(key==='slot0'||key==='slot1')pad.active=Number(key[4]);
    else if(!K.enter(pad,key))return;
    notice='';draw();
  }
  function gameText(){
    if(g.result.type==='mate')return g.result.winner===g.side?'Checkmate. You win.':'Checkmate. Computer wins.';
    return {stalemate:'Stalemate. Draw.',threefold:'Draw by repetition.',fifty:'Draw by the 50-move rule.',insufficient:'Draw: not enough material.',resign:'You resigned.'}[g.result.type];
  }
  function finish(r){
    clearTimeout(waiting);sheet=null;finalBoardOpen=false;g.result=r;g.pending=null;g.summary=P.stats(g.turns,r);
    const known=games.items.some(x=>x.id===g.id);
    if(!known){
      records.play.count+=g.summary.clean;if(g.summary.blind)records.play.blind++;
      for(const k of ['moves','last'])records.play.best[k]=Math.max(records.play.best[k]||0,g.summary.best[k]);
      saveRecords();
      games.items=[g,...games.items].slice(0,50);S.write('games',games);
    }
    saveGame();notify(gameText());draw({focus:true});if(!known&&typeof BIM_DRILLS!=='undefined')BIM_DRILLS.scan(g,ctx);
  }
  function summary(){
    const s=g.summary||P.stats(g.turns,g.result);
    return V.sec(gameText())+'<div class="summary-cells"><p><b>'+s.clean+'</b> first-try blind moves</p><p><b>'+Math.max(s.best.moves,s.best.last)+'</b> best first-try streak</p></div>'+
      (g.boardMode==='board'?V.board(chess,{side:g.side}):
        V.b(finalBoardOpen?'Hide final board':'Show final board','final-board','outline','aria-expanded="'+finalBoardOpen+'" aria-controls="final-position"')+
        '<div id="final-position"'+(finalBoardOpen?'':' hidden')+'>'+(finalBoardOpen?V.board(chess,{side:g.side,id:'final-board'}):'')+'</div>')+
      V.b('Play again','same','primary wide')+
      (typeof BIM_DRILLS!=='undefined'?BIM_DRILLS.chances(g,ctx):'')+V.moveLine(moves,g.side)+playSheet();
  }
  function playSheet(){
    if(!sheet)return '';
    if(sheet.type==='tools')return V.dialog('Play settings',(!g.result?activeBest():'')+'<div class="dialog-grid">'+
      (!g.result&&g.boardMode!=='board'?V.b('Show the current position','peek','outline',chess.turn()===g.side?'':'disabled'):'')+
      V.b('Move history','history','outline',moves.length?'':'disabled')+
      V.b('New game…','new','outline')+(!g.result?V.b('Resign…','resign','outline'):'')+V.b('Close','close','flat')+'</div>');
    if(sheet.type==='new')return V.dialog('Start a new game?',(!g.result?'<p>This replaces the game in progress.</p>':'')+'<div class="dialog-grid">'+V.b('Play as White','start','outline','data-value="w"')+V.b('Play as Black','start','outline','data-value="b"')+V.b('Cancel','close','flat')+'</div>');
    if(sheet.type==='resign')return V.dialog('Resign this game?','<p>It counts as a loss.</p><div class="action-row">'+V.b('Resign','confirm-resign','primary')+V.b('Keep playing','close')+'</div>');
    if(sheet.type==='peek')return V.dialog('Board right now',V.board(chess,{side:g.side,id:'peek-board'})+V.b('Hide board','close','primary wide'));
    if(sheet.type==='history')return V.dialog('Move history',V.moveLine(moves,g.side)+V.b('Close','close','primary wide'));
    return '';
  }
  const modePrefs={
    run:{runSide:['random','w','b'],runPieces:['on','off']},
    finish:{finishHelp:['0','1','2','3']}
  };
  function drillSettings(){
    if(sheet?.type!=='drill-settings')return '';
    const isRun=mode==='run';
    const title=isRun?'Square Run settings':'Blind Finish settings';
    const controls=isRun?
      '<h3>Orientation</h3>'+V.segmented('Orientation',[['random','Random'],['w','White'],['b','Black']],settings.runSide,'pref-runSide')+
      '<h3>Pieces as landmarks</h3>'+V.segmented('Pieces',[['on','Show'],['off','Hide']],settings.runPieces,'pref-runPieces'):
      '<h3>Study time</h3>'+V.segmented('Study time',[['0','No timer'],['1','8 seconds'],['2','4 seconds'],['3','2 seconds']],String(settings.finishHelp),'pref-finishHelp');
    const hint=isRun?'Choices apply to the next run. The current round keeps its timer.':'Applies to the next puzzle. With no timer, hide the board whenever you’re ready.';
    return '<dialog class="mode-settings" aria-labelledby="mode-settings-title"><h2 id="mode-settings-title">'+title+'</h2>'+
      '<p class="minor">'+hint+'</p>'+controls+V.b('Done','mode-settings-done','primary wide')+'</dialog>';
  }
  function closeModeSettings(){
    if(sheet?.type!=='drill-settings')return;
    sheet=null;
    if(mode==='finish')BIM_FINISH.setSettingsOpen?.(false);
    draw({keep:false});$('#toolbar [data-click="game-tools"]')?.focus({preventScroll:true});
  }
  function progressView(){
    const finishes=BIM_FINISH.recordsSummary(records.puzzles);
    return V.sec('Progress')+
    '<section class="settings-block"><h2>Your progress</h2><p><strong>Play a game</strong><br>First-try blind moves: '+(records.play.count||0)+'<br>Full blind games: '+(records.play.blind||0)+'<br>Best blind streak: '+(records.play.best.last||0)+'</p>'+
    '<p><strong>Blind Finish</strong><br>Positions solved without looking: '+finishes.total+'<br>After two hidden moves: '+finishes.twoMoves+'</p>'+
    '<p>Games and records are saved on this device.</p>'+(!S.available()?'<p>Saving is unavailable in this browser.</p>':'')+'</section>'+V.b('Reset local progress…','reset','outline')+
    (sheet?.type==='reset'?V.dialog('Reset local progress?','<p>This removes the current game and its records on this device. Older V4 records stay.</p><div class="action-row">'+V.b('Reset progress','confirm-reset','primary')+V.b('Cancel','close')+'</div>'):'');
  }
  function refocus(e){if(e&&e.target.closest?.('.pad-key')&&!e.sourceCapabilities?.firesTouchEvents)e.preventDefault();}
  app.addEventListener('mousedown',refocus);
  document.addEventListener('click',e=>{
    const route=e.target.closest('[data-route]')?.dataset.route;
    if(route){route==='back'?back():navigate(route);return;}

    const b=e.target.closest('button');if(!b||b.disabled)return;
    const a=b.dataset.click, key=b.dataset.pad;
    if(mode==='home')return;
    if(mode==='run'||mode==='finish'){
      if(a==='game-tools'){
        sheet={type:'drill-settings'};
        if(mode==='finish')BIM_FINISH.setSettingsOpen?.(true);
        draw({keep:false});return;
      }
      if(sheet?.type==='drill-settings'){
        if(a==='mode-settings-done'){closeModeSettings();return;}
        const field=a?.startsWith('pref-')?a.slice(5):'',value=b.dataset.value;
        if(Object.hasOwn(modePrefs[mode],field)&&modePrefs[mode][field].includes(value)){
          settings[field]=field==='finishHelp'?Number(value):value;
          if(field==='finishHelp')settings.finishClockOptIn=value!=='0';
          saveSettings();draw();
        }
        return;
      }
      BIM_DRILLS.click(mode,b,ctx);return;
    }
    if(a==='close'){sheet=null;draw({focus:true});return;}
    if(mode==='settings'){
      if(a==='reset'){sheet={type:'reset'};draw();}
      if(a==='confirm-reset'){S.clear();BIM_FINISH.clearPaused();settings=freshSettings();records={v:5,play:{count:0,blind:0,best:{moves:0,last:0}},run:{},weak:{},puzzles:{}};games={v:5,items:[]};clearTimeout(waiting);g=null;draw({focus:true});}
      return;
    }
    if(b.dataset.square&&g.boardMode==='board'&&chess.turn()===g.side&&!g.result){
      boardFocus=b.dataset.square; const next=V.selectSquare(pad,boardFocus,chess,g.side);pad=next.pad;
      notice='';if(next.submit)submit();else draw();return;
    }
    if(b.dataset.square&&g.boardMode==='empty'&&chess.turn()===g.side&&!g.result&&!promote){boardFocus=b.dataset.square;composeAction('square',boardFocus);return;}
    if(b.dataset.promo){submit(b.dataset.promo);return;}
    if(b.dataset.compose){composeAction(b.dataset.compose,b.dataset.value);return;}
    if(key){padAction(key);return;}
    if(a==='board-mode')changeBoard(b.dataset.value);
    if(a==='game-tools'){sheet={type:'tools'};draw();}
    if(a==='new'){sheet={type:'new'};draw();}
    if(a==='start'){settings.side=b.dataset.value;saveSettings();begin(settings.side,settings.playBoard);draw({focus:true});}
    if(a==='resign'){sheet={type:'resign'};draw();}
    if(a==='confirm-resign')finish({type:'resign',winner:flip(g.side)});
    if(a==='final-board'&&g.result){finalBoardOpen=!finalBoardOpen;draw();return;}
    if(a==='same'||a==='switch'){const side=a==='same'?g.side:flip(g.side);settings.side=side;settings.help=g.help;settings.playBoard=g.boardMode;saveSettings();begin(side,g.boardMode);draw({focus:true});}
    if(a==='peek'){takePeek();}
    if(a==='history'&&moves.length){useAid('movesLooks');sheet={type:'history'};draw();}
    if(a==='dismiss'){g.dismissUntil=g.turns.length+10;saveGame();draw();}
    if(a?.startsWith('chance:')){navigate('finish',a.slice(7));}
  });
  function takePeek(){
    if(chess.turn()!==g.side||!P.blind(g.help))return;
    useAid('peeks');sheet={type:'peek'};draw();
  }
  function path(){const m=location.hash.slice(1);return ['play','run','finish','settings'].includes(m)?m:'home';}
  const url=m=>m==='home'?location.pathname+location.search:'#'+m;
  function enter(m,chance){
    if(mode===m&&!chance)return;
    BIM_DRILLS.leave(mode);
    mode=m;sheet=null;finalBoardOpen=false;
    if(m==='play'&&!g)begin(settings.side,settings.playBoard);
    else if(m==='run'){BIM_RUN.enter(ctx);return;}
    else if(m==='finish'){BIM_FINISH.enter(ctx,chance);return;}
    window.scrollTo(0,0);draw({focus:true,keep:false});
  }
  function navigate(m,chance){
    if(mode===m)return;
    history.pushState({bim:true,inside:mode},'',url(m));enter(m,chance);
  }
  function back(){
    if(history.state?.bim&&history.state.inside){history.back();return;}
    history.replaceState({bim:true},'',url('home'));enter('home');
  }
  window.addEventListener('popstate',()=>enter(path()));
  window.addEventListener('hashchange',()=>enter(path()));
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.defaultPrevented)return;
    if(sheet?.type==='drill-settings'){if(e.key==='Escape'){e.preventDefault();closeModeSettings();}return;}
    if(mode!=='play'){if(mode==='run'||mode==='finish')BIM_DRILLS.keys(mode,e,ctx);return;}
    if(sheet){if(e.key==='Escape'){e.preventDefault();sheet=null;draw({focus:true});}return;}
    if(g.result)return;
    if(g.boardMode!=='hidden'&&V.stepBoard(e,g.side)){boardFocus=document.activeElement?.dataset.square;return;}
    const key=e.key.toLowerCase();
    if(promote&&key.length===1&&'qrbn'.includes(key)){e.preventDefault();submit(key);return;}
    if(promote&&key==='escape'){e.preventDefault();(g.boardMode==='board'?padAction:composeAction)('cancel');return;}
    if(g.boardMode!=='board'&&'PNBRQK'.includes(e.key)&&e.key.length===1){e.preventDefault();composeAction('piece',key);return;}
    if(key==='p'){e.preventDefault();takePeek();return;}
    if(key==='m'&&g.boardMode!=='board'&&chess.turn()===g.side&&moves.length){e.preventDefault();useAid('movesLooks');sheet={type:'history'};draw();return;}
    if(key.length===1&&('abcdefgh12345678'.includes(key))){e.preventDefault();if(g.boardMode==='board')padAction(key);else composeAction('char',key);return;}
    if(key==='backspace'||key==='escape'){e.preventDefault();(g.boardMode==='board'?padAction:composeAction)(key==='backspace'?'back':'clear');return;}
    if(key==='enter'&&!document.activeElement?.closest('button')){e.preventDefault();submit();}
  });
  const ctx={draw,notify,settings:()=>settings,saveSettings,records:()=>records,saveRecords,old:()=>S.read('v4',{}),history:()=>games.items,
    updateChances(game,values){game.chances=values;let slots=30;for(const item of games.items){if(Array.isArray(item.chances)){item.chances=item.chances.slice(0,slots);slots-=item.chances.length;}}S.write('games',games);if(g?.id===game.id&&g.result){saveGame();if(mode==='play')draw();}},mode:()=>mode};
  restore();draw();if(path()!=='home')enter(path());if(g?.result&&!Array.isArray(g.chances))BIM_DRILLS.scan(g,ctx);
})();
