const BIM_AI=(function(){
  const P=BIM_PLAY;
  const weights={p:100,n:300,b:300,r:500,q:900,k:0};
  const other=c=>c==='w'?'b':'w';
  const sq=i=>'abcdefgh'[i&7]+(8-(i>>4));
  const rawUci=m=>sq(m.from)+sq(m.to)+(m.promotion||'');
  function balance(b,side=b.turn()){
    let s=0;for(const x of b._board)if(x)s+=(weights[x.type]||0)*(x.color===side?1:-1);return s;
  }
  const priority=m=>(m.captured?10000+10*weights[m.captured]-weights[m.piece]:0)+(weights[m.promotion]||0);
  function make(b,m){b._makeMove(m);b._incPositionCount();}
  function undo(b){const hash=b._hash;b._undoMove();b._decPositionCount(hash);}
  const DRAW=b=>b.isThreefoldRepetition()||b.isDrawByFiftyMoves()||b.isInsufficientMaterial();
  function search(b,depth,lo,hi,ply,q,limit){
    const stand=balance(b),check=b.isCheck();
    if(--limit.left<0)return stand;
    if(depth<=0&&!check){
      if(stand>=hi)return hi;
      if(stand>lo)lo=stand;
      if(q<=0)return stand;
    }else if(depth<=0&&q<0)return stand;
    const legal=b._moves();
    if(!legal.length)return check?-100000+ply:0;
    if(DRAW(b))return 0;
    const opts=(depth>0||check?legal:legal.filter(m=>m.captured||m.promotion)).sort((a,b)=>priority(b)-priority(a));
    for(const m of opts){make(b,m);const v=-search(b,Math.max(0,depth-1),-hi,-lo,ply+1,depth>0?q:q-1,limit);undo(b);if(v>=hi)return hi;if(v>lo)lo=v;}
    return lo;
  }
  function score(b,m,depth,cap){
    make(b,m);
    const value=-search(b,depth-1,-100001,100001,1,2,{left:cap});
    undo(b);
    return value;
  }
  function findBoard(fen,history){
    try{const g=P.replay(history);if(g.fen()===fen)return g;}catch(_){}
    return new P.Chess(fen);
  }
  const book={
    '':['e2e4'],
    e2e4:['e7e5'],
    'e2e4 e7e5':['b1c3'],
    'e2e4 e7e5 b1c3':['g8f6','b8c6'],
    'e2e4 e7e5 b1c3 g8f6 f2f4':['d7d5'],
    'e2e4 e7e5 b1c3 g8f6 f1c4':['f6e4'],
    'e2e4 e7e5 g1f3':['b8c6']
  };
  function sample(seed,n){
    let t=(seed+0x6D2B79F5)|0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);
    return Math.floor(((t^t>>>14)>>>0)/4294967296*n);
  }
  function botMove(fen,uciHistory,seed){
    const b=findBoard(fen,uciHistory),ply=uciHistory.length,opts=b._moves();if(!opts.length)return null;
    const offered=book[uciHistory.join(' ')];
    const allowed=offered?.filter(x=>opts.some(m=>rawUci(m)===x));
    if(allowed?.length)return allowed[sample(seed^ply,allowed.length)];
    const side=b.turn(),ahead=balance(b,side)>0,queens=b._board.some(x=>x?.type==='q'),scores=[];
    for(const m of opts){
      const castle=m.piece==='k'&&Math.abs(m.to-m.from)===2, f=m.from>>4;
      let bonus=0;
      if(ply<12&&['n','b'].includes(m.piece)&&f===(side==='w'?7:0))bonus+=15;
      if(castle)bonus+=30;
      if(ply<10&&m.piece==='p'&&[3,4].includes(m.from&7))bonus+=10;
      if(m.piece==='k'&&!castle&&queens)bonus-=20;
      if(m.piece==='q'&&ply<8)bonus-=10;
      if(ahead){make(b,m);if(b.isThreefoldRepetition())bonus-=50;undo(b);}
      const value=score(b,m,2,72);
      scores.push([rawUci(m),value+bonus]);
    }
    const high=Math.max(...scores.map(x=>x[1])),tie=scores.filter(x=>x[1]===high).sort((a,b)=>a[0].localeCompare(b[0]));
    return tie[sample(seed^ply,tie.length)][0];
  }
  function tactical(b){
    const base=balance(b),table={};
    for(const raw of b._moves())table[rawUci(raw)]=score(b,raw,3,108)-base;
    return table;
  }
  return {botMove,tactical,balance};
})();
if(typeof module==="object")module.exports=BIM_AI;
