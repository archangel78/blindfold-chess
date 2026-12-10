'use strict';
const fs=require('node:fs'),path=require('node:path');
global.BOARD_CHESS=require('../public/chess-engine');
global.BIM_PLAY=require('../public/play-core');
const A=require('../public/ai'), P=BIM_PLAY;
const mates=[
 ['Italian attack','e4 e5 Bc4 Nc6 Qh5 Nf6'],
 ['Fool’s mate','f3 e5 g4'],
 ['Legal’s mate','e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+ Ke7'],
 ['Caro–Kann smothered mate','e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6'],
 ['Budapest trap','d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4'],
 ['Blackburne trap','e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2'],
 ['Englund trap','d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3'],
 ['Italian attack, different route','e4 e5 Bc4 Nc6 Qf3 Nd4'],
 ['Bird’s opening','f4 e5 g4']
];
const material=[
 ['Vienna · fork','e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6 Nb5 g6 Qf3 f5 Qd5 Qe7'],
 ['Vienna · the exposed queen','e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Qxe5'],
 ['Scandinavian · the queen steps forward','e4 d5 exd5 Qxd5 Nc3 Qb5'],
 ['Queen’s Gambit · the queen steps forward','d4 d5 c4 dxc4 e3 Nc6 Bxc4 Qd5'],
 ['Italian · knight fork','e4 e5 Nf3 Nc6 Bc4 Qg5'],
 ['Vienna · queenside piece','e4 e5 Nc3 Nc6 Bc4 Nb4 a3 Nxc2+ Qxc2 Qg5'],
 ['Vienna · the pinned knight','e4 e5 Nc3 Nf6 f4 exf4 d4 Bb4 e5 Qe7'],
 ['Open game · the light-square bishop','e4 e5 Nf3 Nc6 Bb5 Bd6 Bxc6 dxc6 Nxe5 Bxe5'],
 ['Vienna · open center','e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Nf2'],
 ['Pirc · early queen','e4 d6 d4 Nf6 Nc3 Bg4 f3 Bxf3 Nxf3 Nxe4 Nxe4'],
 ['Scotch · center exchange','e4 e5 Nf3 Nc6 d4 Nf6 dxe5 Nxe4 Bc4 Nxf2']
];
function verify(rows,kind){
 const keep=[];
 for(const [label,san] of rows){
  try{
   const b=new P.Chess(),track=san.split(' ').map(s=>P.uci(b.move(s)));
   if(b.isGameOver())throw Error('game already over');
   const wins=kind==='mate'?b.moves({verbose:true}).filter(x=>x.san.endsWith('#')).map(P.uci):
      Object.entries(A.tactical(b)).filter(([m,delta])=>delta>=200&&delta<90000).sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
   if(wins.length<1)throw Error('No validated payoff');
   keep.push({id:kind+'-'+(keep.length+1),label,kind,moves:track,validated:wins});
   console.log('OK',label,wins.join(', '));
  }catch(e){console.log('NOT SHIPPED',label,e.message);}
 }
 return keep.slice(0,6);
}
const out=[...verify(mates,'mate'),...verify(material,'material')];
if(out.filter(x=>x.kind==='mate').length!==6||out.filter(x=>x.kind==='material').length!==6)throw Error('Not enough validated items');
fs.writeFileSync(path.resolve(__dirname,'../public/puzzles.js'),'/* Reproducible positions from scripts/validate-puzzles.cjs. */\nconst BIM_PUZZLES = '+JSON.stringify(out,null,2)+';\nif(typeof module==="object")module.exports=BIM_PUZZLES;\n');
