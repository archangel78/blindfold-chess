'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Chess}=require('../public/chess-engine');
const {mateNow,mateTwo,forceGain,after,pos,key}=require('./v7-finish-proof.cjs');
const {repairStudy}=require('./v7-finish-retrograde.cjs');
const {makeLong}=require('./v7-finish-long.cjs');
const take=(a,r)=>a[Math.floor(r()*a.length)];
let seed=7273441;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const cells=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(8-(i>>3)));
const name={w:'b',b:'w'};
const square=(x,y)=>'abcdefgh'[x]+(y+1);
const shape=s=>[s.charCodeAt(0)-97,+s[1]-1];
const gap=(a,b)=>{const x=shape(a),y=shape(b);return Math.max(Math.abs(x[0]-y[0]),Math.abs(x[1]-y[1]));};
function make(men,toMove){
 let b=new Chess();b.clear();
 for(const [s,x] of men)b.put({color:x[0],type:x[1]},s);
 const fen=b.fen().replace(' w ',' '+toMove+' ');
 return new Chess(fen);
}
function exactFen(b,toMove=b.turn()){return b.fen().replace(' '+b.turn()+' ',' '+toMove+' ');}
function snapshot(b){return b.fen().split(' ').slice(0,4).join(' ');}
const out=[],seen=new Set();
function collect(board,preview,lead,idPrefix,flavor,rankHint){
 const fp=snapshot(board);
 if(seen.has(fp))return false;
 const mat=Object.values(board.board().flat().filter(Boolean)).length;
 const m1=mateNow(board);
 let kind,answers;
 if(m1.length&&out.filter(p=>p.kind==='mate1').length<34){
  kind='mate1';answers=Object.fromEntries(m1.map(u=>[u,null]));
 }else if(!m1.length&&out.filter(p=>p.kind==='mate2').length<30&&idPrefix==='composition'){
  const m2=mateTwo(board);
  if(Object.keys(m2).length){kind='mate2';answers=m2;}
 }
 if(!kind&&!m1.length&&out.filter(p=>p.kind==='material').length<30){
  // Check for shorter forced wins on historical arrays as well.
  if(idPrefix!=='composition'&&Object.keys(mateTwo(board)).length)return false;
  const material=forceGain(board);
  if(Object.keys(material).length){kind='material';answers=material;}
 }
 if(!kind)return false;
 const sameFlavor=out.filter(p=>p.kind===kind&&p.flavor===flavor);
 if(idPrefix==='composition'&&sameFlavor.length>=8)return false;
 if(kind==='mate2'&&Object.values(answers).every(t=>Object.keys(t).length===1)&&out.filter(p=>p.kind==='mate2'&&Object.values(p.answers).every(t=>Object.keys(t).length===1)).length>=19)return false;
 const count=out.filter(p=>p.kind===kind).length;
 const rank=rankHint??(kind==='mate2'||mat>11?2:lead&&mat>5?1:0);
 out.push({id:'study7-'+kind+'-'+String(count+1).padStart(2,'0'),kind,rank,flavor,side:board.turn(),preview,fen:board.fen(),lead,answers});
 seen.add(fp);return true;
}

// Opening positions rebuilt from legal moves, not from puzzle feeds. Last move is played blind.
const lines=[
 ['Italian','e4 e5 Bc4 Nc6 Qh5 Nf6'],
 ['Caro–Kann','e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6'],
 ['Legal’s motif','e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+ Ke7'],
 ['Blackburne motif','e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2'],
 ['Budapest','d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4'],
 ['Englund','d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3'],
 ['Vienna','e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6 Nb5 g6 Qf3 f5 Qd5 Qe7'],
 ['Vienna','e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Qxe5'],
 ['Scandinavian','e4 d5 exd5 Qxd5 Nc3 Qb5'],
 ['Queen’s Gambit','d4 d5 c4 dxc4 e3 Nc6 Bxc4 Qd5'],
 ['Italian','e4 e5 Nf3 Nc6 Bc4 Qg5'],
 ['Vienna','e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Nf2'],
 ['Scotch','e4 e5 Nf3 Nc6 d4 Nf6 dxe5 Nxe4 Bc4 Nxf2']
];
for(const [label,line] of lines){
 const b=new Chess(),moves=line.split(' '),last=moves.pop();
 for(const san of moves)b.move(san);
 const prev=b.fen(),m=b.move(last);
 collect(b,prev,[m.from+m.to+(m.promotion||'')],'opening',label,2);
}
const motifs=[['Queen and king','q',''],['Rook and king','r',''],['Doubled rooks','rr',''],['Bishop pair','bb','p'],['Rook and bishop','rb','p'],
 ['Rook and knight','rn','p'],['Queen and knight','qn','r'],['Queen and bishop','qb','r'],['Heavy pieces','rq','n'],
 ['Knight fork','nr','r'],['Bishop line','bq','n'],['King and pawn finishing','q','p'],['Rook and pawns','rp','p'],
 ['Two knights and rook','nnr','p'],['Material exchange','rqb','bn'],['Minor-piece win','nbp','rq']];
const edges=cells.filter(s=>'ah'.includes(s[0])||'18'.includes(s[1]));
for(let attempt=0;attempt<12000;attempt++){
 if(out.filter(p=>p.kind==='mate1').length>=34&&out.filter(p=>p.kind==='mate2').length>=30&&out.filter(p=>p.kind==='material').length>=30)break;
 const [label,offense,defense]=take(motifs,rand), defender=rand()<.53?'b':'w',attacker=name[defender];
 const bad=take(rand()<.85?edges:cells,rand),good=take(cells.filter(s=>gap(s,bad)>=2&&(gap(s,bad)<=4||offense.length>1)),rand),men=[[bad,defender+'k'],[good,attacker+'k']];
 let occupied=new Set([bad,good]);
 for(const [set,color] of [[offense,attacker],[defense,defender]]){
  for(const x of set){
   const candidates=cells.filter(s=>!occupied.has(s)&&(x!=='p'||!'18'.includes(s[1])));
   const s=take(candidates,rand);occupied.add(s);men.push([s,color+x]);
  }
 }
 try{
  let b=make(men,defender);
  if(new Chess(exactFen(b,attacker)).isCheck())continue; // Can't leave the side that just moved in check.
  const legal=b._moves();if(!legal.length)continue;
  // Most studies ask you to apply an actual opposing move first. Some small studies go right to the answer.
  let lead=[],preview;
  if(rand()<.78){
   const m=take(legal,rand);preview=b.fen();lead=[key(m)];b.move({from:pos(m.from),to:pos(m.to),promotion:m.promotion});
  }else{
   if(b.isCheck())continue; // Attacker to move in a legal, not already impossible, position.
   b=new Chess(exactFen(b,attacker));preview=b.fen();
  }
  if(b.isGameOver())continue;
  collect(b,preview,lead,'composition',label,null);
 }catch(e){throw Error(label+': '+e.message);}
}
const counts=Object.fromEntries(['mate1','mate2','material'].map(k=>[k,out.filter(p=>p.kind===k).length]));
const beginner=out.filter(p=>p.rank===0&&p.kind==='mate1'&&p.lead.length===1).sort((a,b)=>b.fen.length-a.fen.length);
if(counts.mate1<20||counts.mate2<15||counts.material<18||beginner.length<5)throw Error('Inadequate deck '+JSON.stringify(counts));
const entry=beginner.find(x=>x.side==='w'&&x.lead[0]==='h5h6'&&Object.hasOwn(x.answers,'e1h4'))||beginner[0];
const old=[entry,...out.filter(x=>x!==entry)];
const repaired=old.map(p=>repairStudy(p,lines.some(([label])=>label===p.flavor))).filter(Boolean);
if(repaired.length<old.length)throw Error('Missing legal unseen predecessor: '+old.filter(x=>!repaired.some(d=>d.id===x.id||d.id===x.id+'-u')).map(x=>x.id).join(', '));
const transfers={};
for(const p of repaired){
 const row=transfers[p.rank]??={zero:0,one:0,changed:0,forced:0,same:0};
 row[p.lead.length?'one':'zero']++;
 row[p.transition==='changes-winner'?'changed':p.transition==='forced-evasion'?'forced':'same']++;
}
if(repaired.some(p=>p.lead.length!==1))throw Error('Normal rounds must contain exactly one unseen legal move');
const deck=repaired.filter(p=>p.transition!=='legal-update');
const shipped=Object.fromEntries(['mate1','mate2','material'].map(k=>[k,deck.filter(p=>p.kind===k).length]));
if(deck.length<75||deck.filter(p=>p.rank===0).length<25||Object.values(shipped).some(n=>n<21))throw Error('Too few real transfer studies.');
const long=makeLong(deck);
if(long.length<8||!long.some(p=>p.base===deck[0].id)||new Set(long.map(p=>p.kind)).size<3)throw Error('Long-line extension is not useful enough to ship.');
const js='/* V7 original/legally replayed studies. Rebuild: node scripts/v7-finish-generate.cjs */\n'+
 'const BIM_STUDIES = '+JSON.stringify(deck)+';\n'+
 'const BIM_LONG_STUDIES = '+JSON.stringify(long)+';\n'+
 'if(typeof module==="object"){Object.defineProperty(BIM_STUDIES,"long",{value:BIM_LONG_STUDIES});module.exports=BIM_STUDIES;}\n';
const file=path.resolve(__dirname,'../public/finish-studies.js');
if(process.argv.includes('--check')){if(fs.readFileSync(file,'utf8')!==js)throw Error('Deck not reproducible');}
else fs.writeFileSync(file,js);
console.log(JSON.stringify({counts,transfers,shipped,shippedCount:deck.length,longCount:long.length,longKinds:Object.fromEntries(['mate1','mate2','material'].map(k=>[k,long.filter(p=>p.kind===k).length])),flavors:[...new Set(deck.map(x=>x.flavor))],size:Buffer.byteLength(js),first:deck[0]},null,2));
