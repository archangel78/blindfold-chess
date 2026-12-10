const BIM_PLAY=(function(){
  const {Chess}=BOARD_CHESS;
  const help=['board','glance','moves','last'],name={board:'Board',glance:'Glance',moves:'Moves',last:'Last move'};
  const uci=m=>m.from+m.to+(m.promotion||'');
  const parsed=s=>({from:s.slice(0,2),to:s.slice(2,4),promotion:s[4]});
  function replay(list,start){const b=new Chess(start);for(const m of list){if(typeof m!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))throw Error('Invalid move history');b.move(parsed(m));}return b;}
  function match(b,from,to){
    if(b.get(from)?.type==='k'&&b.get(to)?.color===b.turn()&&b.get(to)?.type==='r'&&from[0]==='e'&&to[1]===from[1]&&['a','h'].includes(to[0]))to=(to[0]==='a'?'c':'g')+to[1];
    return b.moves({square:from,verbose:true}).filter(m=>m.to===to);
  }
  const blind=h=>h==='moves'||h==='last';
  const aided=t=>!!(t.seen||t.peeks||t.looks||t.movesLooks);
  const clean=t=>blind(t.help)&&!aided(t)&&!t.illegal;
  function freshTurn(h){return {help:h,seen:!blind(h),peeks:0,looks:0,movesLooks:0,illegal:0,ms:0};}
  function end(b){
    if(b.isCheckmate())return {type:'mate',winner:b.turn()==='w'?'b':'w'};
    if(b.isStalemate())return {type:'stalemate',winner:null};
    if(b.isThreefoldRepetition())return {type:'threefold',winner:null};
    if(b.isDrawByFiftyMoves())return {type:'fifty',winner:null};
    if(b.isInsufficientMaterial())return {type:'insufficient',winner:null};
    return null;
  }
  function stats(turns,result){
    let count=0,streak=0,best={moves:0,last:0},last=null;
    for(const t of turns){
      if(clean(t)){count++;streak=last===t.help?streak+1:1;best[t.help]=Math.max(best[t.help],streak);last=t.help;}
      else{streak=0;last=null;}
    }
    return {clean:count,total:turns.length,best,peeks:turns.filter(t=>t.peeks).map(t=>({move:Math.floor(t.ply/2)+1,count:t.peeks})),blind:!!result&&result.type!=='resign'&&turns.length>0&&turns.every(t=>t.help==='last'&&!aided(t))};
  }
  function suggestion(g){
    if((g.dismissUntil||0)>g.turns.length)return null;
    const rows=g.turns.slice(),h=g.help,i=help.indexOf(h);
    if(i>0&&rows.slice(-5).filter(t=>t.peeks||t.looks||t.movesLooks).length>=3)return {help:help[i-1],copy:'Want more help for a bit? You can switch back any time.'};
    const n={board:5,glance:12,moves:15}[h];
    if(!n||rows.length<n||!rows.slice(-n).every(t=>t.help===h&&(h==='moves'?clean(t):!t.illegal&&!t.looks&&!t.peeks&&!t.movesLooks)))return null;
    return {help:help[i+1],copy:{board:'5 moves, all entered first try. Try Glance? The board hides when you start tapping.',glance:'You’re holding it. Try Moves: no board, just the move list.',moves:'15 clean turns. Try Last move: only the latest moves are shown.'}[h]};
  }
  return {Chess,help,name,uci,parsed,replay,match,blind,aided,clean,freshTurn,end,stats,suggestion};
})();
if(typeof module==="object")module.exports=BIM_PLAY;
