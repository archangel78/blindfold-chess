'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const a=require('node:assert/strict');
const {test}=require('node:test');
const {Chess}=require('../public/chess-engine.js');
test('Offline asset exposes chess.js even without a module, process, or network',()=>{
 const context=vm.createContext({});
 const src=fs.readFileSync(path.resolve(__dirname,'../public/chess-engine.js'),'utf8');
 vm.runInContext(src,context);
 const value=vm.runInContext('new BOARD_CHESS.Chess().moves().length',context);
 a.equal(value,20);
 a.equal(vm.runInContext('typeof require + typeof fetch + typeof module',context),'undefinedundefinedundefined');
});
test('Enforces turn, paths, checks, and en passant with reversible history',()=>{
 const g=new Chess();
 a.throws(()=>g.move({from:'e7',to:'e5'}));a.throws(()=>g.move({from:'a1',to:'a4'}));
 for(const san of ['e4','a6','e5','d5'])g.move(san);
 const take=g.move({from:'e5',to:'d6'});
 a.equal(take.san,'exd6');a.equal(take.isEnPassant(),true);a.equal(g.get('d5'),undefined);
 g.undo();a.equal(g.get('d5').type,'p');a.equal(g.get('e5').color,'w');
 const pinned=new Chess('4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1');
 a.throws(()=>pinned.move({from:'e2',to:'d3'}));
});
test('Castling moves the rook and cannot pass through a checked square',()=>{
 const g=new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 a.equal(g.move({from:'e1',to:'g1'}).san,'O-O');
 a.equal(g.get('f1').type,'r');a.equal(g.get('h1'),undefined);
 const illegal=new Chess('r3kr1r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 a.throws(()=>illegal.move({from:'e1',to:'g1'}));
 a.equal(illegal.move({from:'e1',to:'c1'}).san,'O-O-O');
});
test('Promotions accept all four pieces and require a choice in coordinate input',()=>{
 const original='7k/P7/8/8/8/8/8/7K w - - 0 1';
 const g=new Chess(original);a.throws(()=>g.move({from:'a7',to:'a8'}));
 for(const promotion of ['q','r','b','n']){
  const p=new Chess(original),move=p.move({from:'a7',to:'a8',promotion});
  a.equal(move.promotion,promotion);a.equal(p.get('a8').type,promotion);
 }
});
test('Recognizes mate, stalemate, repetition, and insufficient material',()=>{
 const g=new Chess();
 for(const m of ['f3','e5','g4','Qh4#'])g.move(m);
 a.equal(g.isCheckmate(),true);a.equal(g.isGameOver(),true);a.equal(g.moves().length,0);
 const stale=new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
 a.equal(stale.isStalemate(),true);a.equal(stale.isCheckmate(),false);
 const draw=new Chess();
 for(const m of ['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8'])draw.move(m);
 a.equal(draw.isThreefoldRepetition(),true);a.equal(draw.isDraw(),true);
 a.equal(new Chess('7k/8/8/8/8/8/8/K7 w - - 0 1').isInsufficientMaterial(),true);
});
