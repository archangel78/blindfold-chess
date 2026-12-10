'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {Chess}=require('../public/chess-engine');
const D=require('../public/finish-studies'),P=require('../scripts/v7-finish-proof.cjs');
const {transitions}=require('../scripts/v7-finish-retrograde.cjs');
const canon=m=>m.from+m.to+(m.promotion||'');
const run=(b,u)=>b.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const ids=new Set(),boards=new Set();
test('83 unique complete legal transfer states; mandatory SAN changes a winner or is a forced evasion',()=>{
 a.equal(D.length,83);
 for(const study of D){
  a.ok(!ids.has(study.id));ids.add(study.id);
  const b=new Chess(study.preview);
  a.equal(study.lead.length,1);a.notEqual(b.turn(),study.side);
  a.ok(['changes-winner','forced-evasion'].includes(study.transition));
  a.equal(transitions(study,study.preview),study.transition);
  a.equal(b.board().flat().filter(x=>x?.type==='k').length,2);
  for(const u of study.lead){const m=run(b,u);a.ok(m.san);a.equal(canon(m),u);}
  a.equal(b.fen(),study.fen);a.equal(b.turn(),study.side);a.equal(b.isGameOver(),false);
  const head=b.fen().split(' ').slice(0,4).join(' ');a.ok(!boards.has(head));boards.add(head);
  const sid=b.turn(),other=sid==='w'?'b':'w';a.equal(new Chess(b.fen().replace(' '+sid+' ',' '+other+' ')).isCheck(),false);
 }
 a.ok(D.filter(x=>x.rank<2&&x.lead.length).length>24);
 a.ok(new Set(D.map(x=>x.flavor)).size>=20);
 a.deepEqual(Object.fromEntries(['mate1','mate2','material'].map(k=>[k,D.filter(x=>x.kind===k).length])),{mate1:28,mate2:29,material:26});
 a.deepEqual([0,1,2].map(rank=>D.filter(x=>x.rank===rank).length),[34,12,37]);
 const beginner=D[0];
 a.equal(beginner.side,'w');
 const start=new Chess(beginner.preview.replace(' b ',' w '));
 a.ok(!P.mateNow(start).includes('e1h4'),'before the hidden king move, Qh4 is not mate');
 a.ok(P.mateNow(new Chess(beginner.fen)).includes('e1h4'));
});
test('Every M1 and M2 solution is exhaustive; defenses, strongest reply and equivalent finishes are legal',()=>{
 let varied=0,alternates=0;
 for(const x of D.filter(p=>p.kind!=='material')){
  const b=new Chess(x.fen);
  if(x.kind==='mate1'){a.deepEqual(P.mateNow(b).sort(),Object.keys(x.answers).sort());continue;}
  a.deepEqual(P.mateNow(b),[],'a mate-one is not a mate-two study');
  a.deepEqual(P.mateTwo(b),x.answers);
  for(const [opening,rule] of Object.entries(x.answers)){
   const p=new Chess(x.fen);run(p,opening);
   a.deepEqual(p.moves({verbose:true}).map(canon).sort(),Object.keys(rule).sort());
   const reply=P.bestDefense(p,rule);a.ok(reply);
   if(Object.keys(rule).length>1)varied++;
   a.equal(rule[reply].length,Math.min(...Object.values(rule).map(a=>a.length)));
   run(p,reply);
   a.deepEqual(P.mateNow(p).sort(),rule[reply].slice().sort());
   if(rule[reply].length>1)alternates++;
   for(const finish of rule[reply]){run(p,finish);a.equal(p.isCheckmate(),true);p.undo();}
  }
 }
 a.ok(varied>=10);a.ok(alternates>=2);
});
test('Material tactics use actual two-pawn gain after any legal response or a verified forcing continuation',()=>{
 let line=0,alternates=0;
 for(const x of D.filter(p=>p.kind==='material')){
  const b=new Chess(x.fen), base=P.material(b,b.turn()),side=b.turn();
  a.deepEqual(P.mateNow(b),[]);a.deepEqual(P.mateTwo(b),{});
  a.deepEqual(P.forceGain(b),x.answers);
  if(Object.keys(x.answers).length>1)alternates++;
  for(const [opening,rule] of Object.entries(x.answers)){
   const p=new Chess(x.fen);run(p,opening);
   a.ok(rule.gain>=2);
   const all=p.moves({verbose:true}).map(canon).sort();
   if(!rule.replies){
    for(const reply of all){run(p,reply);a.ok(P.material(p,side)-base>=2);p.undo();}
    continue;
   }
   line++;
   a.deepEqual(Object.keys(rule.replies).sort(),all);
   const reply=P.bestDefense(p,rule.replies);run(p,reply);
   for(const [ours] of rule.replies[reply]){
    run(p,ours);
    a.ok(p.isCheckmate()||P.material(p,side)-base>=2);
    for(const response of p.moves({verbose:true}).map(canon)){run(p,response);a.ok(P.material(p,side)-base>=2);p.undo();}
    p.undo();
   }
  }
 }
 a.ok(line>=12);a.ok(alternates>=5);
});

test('Optional 2-ply variants keep small positions and require both cues, not a slower duplicate',()=>{
 const L=require('../scripts/v7-finish-long.cjs'),{head}=require('../scripts/v7-finish-retrograde.cjs');
 a.equal(D.long.length,17);a.equal(new Set(D.long.map(x=>x.base)).size,17);
 a.deepEqual(Object.fromEntries(['mate1','mate2','material'].map(k=>[k,D.long.filter(x=>x.kind===k).length])),{mate1:6,mate2:6,material:5});
 for(const q of D.long){
  const base=D.find(x=>x.id===q.base);a.ok(base);
  a.equal(q.id,base.id+'-line2');a.equal(q.lead.length,2);a.equal(q.lead[1],base.lead[0]);a.ok(L.qty(q.preview)<=7);
  const b=new Chess(q.preview);a.equal(b.turn(),q.side);
  const first=L.move(b,q.lead[0]);a.equal(first.color,q.side);
  a.notEqual(first.from,first.to);a.equal(head(b.fen()),head(base.preview));
  a.ok(Object.keys(q.answers).every(u=>u.startsWith(first.to)));
  const response=L.move(b,q.lead[1]);a.notEqual(response.color,q.side);
  a.equal(b.fen(),q.fen);a.equal(head(q.fen),head(base.fen));a.deepEqual(q.answers,base.answers);
  const skipped=new Chess(L.who(q.preview,response.color));a.equal(L.move(skipped,q.lead[1]).san,response.san);
  a.equal(L.noTacticalWin(skipped,q.kind),true);
 }
});
