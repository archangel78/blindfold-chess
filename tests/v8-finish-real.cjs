'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {Chess}=require('../public/chess-engine.js');
const deck=require('../public/finish-real-studies.js');
const undo=(b,move,f)=>{b.move(move);try{return f();}finally{b.undo();}};
const pieces=s=>s.split(' ')[0].replace(/[^a-z]/ig,'').length;
const shape=s=>s.split(' ').slice(0,4).join(' ');
const source=path.join(__dirname,'../data/v8-finish-real-selected.csv');
const data=new Map(fs.readFileSync(source,'utf8').trimEnd().split('\n').slice(1).map(s=>s.split(',')).map(row=>[row[0],row]));
const move=u=>({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const cmp=x=>Object.keys(x).slice().sort();
const uci=m=>m.from+m.to+(m.promotion||'');
test('curated CSV checksum can rebuild exact browser puzzle bundle',()=>{
 const out=execFileSync(process.execPath,[path.join(__dirname,'../scripts/v8-finish-real.cjs'),'--check'],{encoding:'utf8'});
 a.match(out,/REAL_DECK_PROOF_OK/);
});
test('real-deck density, opponents and themes span more than sparse mate drills',()=>{
 a.equal(deck.length,data.size);
 a.ok(deck.filter(p=>p.pieces<=8).length>=12);
 a.ok(deck.filter(p=>p.pieces>=9&&p.pieces<=13).length>=14);
 a.ok(deck.filter(p=>p.pieces>=14&&p.pieces<=18).length>=12);
 a.ok(deck.filter(p=>p.pieces>=19).length>=8);
 a.ok(new Set(deck.map(p=>p.flavor)).size>=10);
 a.equal(new Set(deck.map(p=>p.sourceGame)).size,deck.length);
 a.equal(new Set(deck.map(p=>shape(p.fen))).size,deck.length);
 a.deepEqual([...new Set(deck.map(p=>p.side))].sort(),['b','w']);
 a.deepEqual([...new Set(deck.map(p=>p.kind))].sort(),['mate1','mate2','material']);
});
test('preserves the actual source FEN and hidden opponent move and replays every accepted mate defense',()=>{
 for(const p of deck){
  const [sourceId,fen,sourceLine,rating]=data.get(p.sourceId);
  const [pre,answer]=sourceLine.split(' ');
  const board=new Chess(p.preview), original=new Chess(fen);
  a.equal(sourceId,p.sourceId);a.equal(p.id,'real8-'+sourceId);
  a.equal(p.preview,original.fen());a.equal(p.sourceRating,Number(rating));a.equal(pieces(p.preview),p.pieces);
  a.notEqual(board.turn(),p.side);a.deepEqual(p.lead,[pre]);a.notEqual(shape(p.preview),shape(p.fen));
  const hidden=board.move(move(pre));a.equal(uci(hidden),pre);a.equal(board.fen(),p.fen);a.equal(board.turn(),p.side);
  a.equal(p.transition,'changes-winner');a.ok(Object.hasOwn(p.answers,answer));
  if(p.kind==='material')continue;
  for(const [first,defenses] of Object.entries(p.answers)){
   undo(board,move(first),()=>{
    if(p.kind==='mate1')a.ok(board.isCheckmate());
    else{
     a.deepEqual(cmp(defenses),board.moves({verbose:true}).map(uci).sort());
     for(const [defense,finishes] of Object.entries(defenses))
      undo(board,move(defense),()=>{for(const finish of finishes)undo(board,move(finish),()=>a.ok(board.isCheckmate()));});
    }
   });
  }
 }
});
test('a real position requires updating a non-king piece: Qg4 is not mate before the unseen Qg6',()=>{
 const p=deck.find(p=>p.sourceId==='0MTBH');
 const before=new Chess(p.preview.replace(' b ',' w '));
 a.equal(before.move('Qg4+').san,'Qg4+');a.equal(before.isCheckmate(),false);
 const doIt=new Chess(p.preview);
 a.equal(doIt.move(move(p.lead[0])).san,'Qg6');
 a.equal(doIt.move('Qg4#').san,'Qg4#');a.ok(doIt.isCheckmate());
});
