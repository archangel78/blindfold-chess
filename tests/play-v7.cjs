'use strict';
const a=require('node:assert/strict'),t=require('node:test');
const {Chess}=require('../public/chess-engine.js'),M=require('../public/move-entry.js');
const mk=(piece,square)=>{const s=M.make();M.input(s,'piece',piece);M.input(s,'square',square);return s;};
const move=(b,s,p)=>{const out=M.resolve(b,s,p);a.equal(out.kind,'move');return out.move;};
t('a pawn defaults to tapping only file and rank; a named piece submits only on resolve',()=>{
  const b=new Chess(),s=M.make();
  a.equal(s.piece,'p');M.input(s,'char','e');a.equal(M.ready(s),false);M.input(s,'char','4');
  a.equal(M.ready(s),true);a.equal(b.history().length,0);a.equal(move(b,s).san,'e4');a.equal(b.history().length,0);
  const n=mk('n','f3');a.equal(move(b,n).san,'Nf3');M.input(n,'back');a.equal(M.square(n.dest),'');
});
t('ambiguous knight moves disclose only necessary input kind and accept a manually chosen file',()=>{
  const b=new Chess();for(const m of ['Nf3','a6','d4','a5'])b.move(m);
  const s=mk('n','d2'),ask=M.resolve(b,s);a.deepEqual(ask,{kind:'ambiguous',need:'file'});
  M.ask(s,ask.need);a.equal(M.input(s,'char','2'),false);M.input(s,'char','a');a.equal(M.resolve(b,s).kind,'illegal');
  M.input(s,'char','f');a.equal(move(b,s).from,'f3');M.input(s,'edit');a.equal(s.ask,null);a.equal(M.square(s.dest),'d2');
  M.input(s,'clear');a.equal(M.ready(s),false);a.equal(s.piece,'p');
});
t('rank-only and full-origin ambiguity do not leak actual legal origins',()=>{
  const two=new Chess('4k3/8/8/2N5/8/2N5/8/4K3 w - - 0 1');
  const s=mk('n','e4');
  a.deepEqual(M.resolve(two,s),{kind:'ambiguous',need:'rank'});M.ask(s,'rank');M.input(s,'char','5');a.equal(move(two,s).from,'c5');
  const three=new Chess('4k3/8/8/2N3N1/8/2N5/8/4K3 w - - 0 1');
  const d=mk('n','e4');a.deepEqual(M.resolve(three,d),{kind:'ambiguous',need:'square'});M.ask(d,'square');M.input(d,'square','g5');a.equal(move(three,d).from,'g5');
});
t('a pinned candidate does not produce a false ambiguity',()=>{
  const b=new Chess('4r1k1/8/8/8/8/4N3/1N6/4K3 w - - 0 1');
  const s=mk('n','d4');const out=M.resolve(b,s);
  a.equal(out.kind,'illegal'); // Neither knight can move without exposing or missing the king's defense.
  const y=mk('n','c4');a.equal(move(b,y).from,'b2');
});
t('ambiguous pawn captures request a file; castling and en passant obey engine legality',()=>{
  const b=new Chess();for(const m of ['d4','g6','f4','e5'])b.move(m);
  const s=mk('p','e5');a.deepEqual(M.resolve(b,s),{kind:'ambiguous',need:'file'});M.ask(s,'file');M.input(s,'char','d');a.equal(move(b,s).san,'dxe5');
  const castle=new Chess('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  a.equal(move(castle,mk('k','g1')).san,'O-O');a.equal(move(castle,mk('k','c1')).san,'O-O-O');
  const blocked=new Chess('4k3/8/8/8/8/5r2/8/R3K2R w KQ - 0 1');a.equal(M.resolve(blocked,mk('k','g1')).kind,'illegal');
  const ep=new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');a.equal(move(ep,mk('p','d6')).san,'exd6');
});
t('promotion explicitly asks piece, supports underpromotion, and does not move early',()=>{
  const b=new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1'),s=mk('p','a8');
  a.deepEqual(M.resolve(b,s),{kind:'promotion'});a.equal(b.history().length,0);
  a.equal(move(b,s,'n').promotion,'n');a.equal(M.resolve(b,s,'k').kind,'illegal');
});

t('blind tactics can have no default piece without changing ordinary pawn shortcuts',()=>{
 const Neutral=M.make(null),simple=M.make();
 a.equal(simple.piece,'p');a.equal(Neutral.piece,null);
 for(const k of 'e4')M.input(Neutral,'char',k);
 a.equal(M.ready(Neutral),false);M.input(Neutral,'piece','p');a.equal(M.ready(Neutral),true);
 M.input(Neutral,'clear');a.equal(Neutral.piece,null);a.equal(M.ready(Neutral),false);
});
