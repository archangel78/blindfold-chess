'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
global.BOARD_CHESS=require('../public/chess-engine');
global.BIM_PLAY=require('../public/play-core');
const P=BIM_PLAY,A=require('../public/ai'),K=require('../public/pad'),decks=require('../public/puzzles');
const sanity=value=>a.ok(typeof value==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(value));
const san=(s,start)=>{const b=new P.Chess(start);return s.split(' ').map(x=>P.uci(b.move(x)));};
test('Two-slot coordinate editing, Back, explicit submit, and rank-first entries',()=>{
 const p=K.make(2);
 for(const x of 'e2e')K.enter(p,x);K.back(p);a.deepEqual(p.slots.map(K.str),['e2','']);a.equal(p.active,1);
 for(const x of 'e3')K.enter(p,x);a.deepEqual(p.slots.map(K.str),['e2','e3']);
 p.active=1;K.enter(p,'4');a.deepEqual(p.slots.map(K.str),['e2','e4']);a.match(K.render(p),/Play move/);a.match(K.render(p),/<b>e2<\/b>.*<b>e4<\/b>/);
 const q=K.make(2);for(const x of '2e4e')K.enter(q,x);a.deepEqual(q.slots.map(K.str),['e2','e4']);
 q.active=1;K.enter(q,'2');a.match(K.render(q),/Pick two different squares/);
});
test('Both castling entries resolve identically; invalid hidden moves are never returned',()=>{
 const g=new P.Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 for(const to of ['g1','h1'])a.equal(P.match(g,'e1',to)[0].san,'O-O');
 a.equal(P.match(g,'e1','e3').length,0);a.equal(P.match(g,'e1','a1')[0].san,'O-O-O');
});
test('Opening book and off-book search respond legally to actual positions; seed is reproducible',()=>{
 for(const input of ['e4','a3','d4','e4 e5 Nc3','e4 e5 Nc3 Nf6 f4 d5 fxe5','d4 Nf6 c4 e6 Nc3','e4 c5 Nf3 d6 d4 cxd4 Nxd4']){
  const hist=san(input),b=P.replay(hist),choice=A.botMove(b.fen(),hist,425);
  sanity(choice);a.equal(A.botMove(b.fen(),hist,425),choice);
  a.ok(b.move(P.parsed(choice)).san);
  if(input==='e4')a.equal(choice,'e7e5');
  if(input==='a3')a.notEqual(choice,'e7e5');
 }
 const empty=new P.Chess();a.equal(A.botMove(empty.fen(),[],441),'e2e4');
 const loose=new P.Chess('7k/8/8/3q4/4P3/8/8/K7 w - - 0 1');
 a.equal(A.botMove(loose.fen(),[],440),'e4d5');a.equal(A.tactical(loose).e4d5,900);
});
test('Hidden turn awards reflect aid use and illegality, help buckets, recommendation, and resign exclusion',()=>{
 const x={...P.freshTurn('moves'),ply:8},y={...P.freshTurn('last'),ply:10},shown={...x,seen:true},peek={...y,peeks:2},illegal={...x,illegal:1};
 a.equal(P.clean(x),true);a.equal(P.clean(shown),false);a.equal(P.clean(peek),false);a.equal(P.clean(illegal),false);
 a.deepEqual(P.stats([x,x,shown,x,y,peek,y],{type:'mate'}).best,{moves:2,last:1});
 a.equal(P.stats([y],{type:'resign'}).blind,false);a.equal(P.stats([y],{type:'mate'}).blind,true);
 a.equal(P.stats([y,peek],{type:'mate'}).blind,false);a.equal(P.stats([x,y],{type:'mate'}).blind,false);
 a.equal(P.suggestion({help:'board',turns:Array(5).fill(P.freshTurn('board'))}).help,'glance');
 a.equal(P.suggestion({help:'moves',turns:Array(15).fill(x)}).help,'last');
 a.equal(P.suggestion({help:'board',dismissUntil:20,turns:Array(5).fill(P.freshTurn('board'))}),null);
});
test('All 12 curated positions replay; exact mates and validated material moves are legal',()=>{
 a.equal(decks.length,12);
 for(const q of decks){
  const b=P.replay(q.moves);a.ok(b.moves().length);a.ok(q.validated.length);
  if(q.kind==='mate'){a.deepEqual(b.moves({verbose:true}).filter(x=>x.san.endsWith('#')).map(P.uci).sort(),q.validated.slice().sort());continue;}
  const scores=A.tactical(b);for(const u of q.validated)a.ok(scores[u]>=200,u);
 }
 const best=decks.find(x=>x.label.includes('Scandinavian'));a.ok(best.validated.length>1);
 // Both mates in this fixture qualify under the exact rules predicate.
 const q=new P.Chess('k7/2K5/1Q6/8/8/8/8/8 w - - 0 1'),mates=q.moves({verbose:true}).filter(m=>m.san.endsWith('#'));
 a.ok(mates.length>1);for(const m of mates){const copy=new P.Chess(q.fen());copy.move(P.parsed(P.uci(m)));a.equal(copy.isCheckmate(),true);}
});
