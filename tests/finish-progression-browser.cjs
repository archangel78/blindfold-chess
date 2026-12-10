'use strict';
const a=require('node:assert/strict'),f=require('./finish-v8-support.cjs');
f.exercise(async({url,page})=>{
 const p=await page(390,740);
 await p.addInitScript(()=>{Math.random=()=>.015;});
 await p.goto(url);await f.route(p,'finish').tap();
 const count=await p.evaluate(()=>typeof BIM_REAL_STUDIES==='undefined'?0:BIM_REAL_STUDIES.length);
 const events=[];
 const state=async()=>(await f.settings(p)).finishAdapt8;
 const next=()=>f.action(p,'finish-next').tap();
 const solve=async help=>{
  const puzzle=await f.selected(p), outcome=await f.solve(p,puzzle,{help,preferShort:true});
  events.push({id:puzzle.id,n:puzzle.pieces,cues:puzzle.lead.length,outcome:outcome.stage,level:(await state()).level});
  return puzzle;
 };
 await solve(false);a.equal((await state()).level,0);await next();
 const second=await solve(true);
 if(count)a.match(second.id,/^real8-/,'after the gentle introduction, next round is a real game');
 a.equal(Object.hasOwn(await f.records(p),second.id),false);
 a.equal((await state()).level,0);await next();
 await solve(false);await next();
 await solve(false);
 a.equal((await state()).level,1,'three successful positions with room for one assisted solve');await next();
 let shown=await f.selected(p);a.equal(shown.lead.length,2);a.ok(shown.pieces<=7);
 await f.action(p,'finish-study-done').tap();
 a.equal(await p.locator('.finish-cue li').count(),2);
 const chess=new f.Chess(shown.fen);
 const miss=chess.moves({verbose:true}).find(m=>!m.san.endsWith('#')&&!Object.hasOwn(shown.answers,m.from+m.to+(m.promotion||'')));
 a.ok(miss);await f.touchMove(p,miss);a.match(await p.locator('.pad-note').innerText(),/not the winning one/);
 a.equal((await state()).history.length,0,'an ordinary miss is not a help signal');
 await f.action(p,'finish-replay').tap();a.equal((await f.selected(p)).id,shown.id);
 a.equal(await p.locator('main .board .piece').count(),shown.pieces);
 await f.action(p,'finish-study-done').tap();a.equal(await p.locator('.finish-cue li').count(),2);
 events.push({id:shown.id,n:shown.pieces,cues:2,outcome:'replay',level:1});
 await next();shown=await f.selected(p);a.equal(shown.lead.length,1,'help prompts a gentler next round');
 a.equal((await state()).history.length,1,'a replay and its skip count as one help');
 a.equal((await state()).level,1,'single replay cannot demote');await next();
 a.equal((await state()).level,0,'repeated help eases progression');
 a.equal((await f.selected(p)).lead.length,1);
 for(let i=0;i<3;i++){await solve(false);await next();}
 const long=await solve(false);
 a.equal(long.lead.length,2);a.equal((await f.records(p))[long.id],0);await next();
 await solve(false);await next();await solve(false);await next();
 if(count){
  a.equal((await state()).level,2);const medium=await f.selected(p);
  a.ok(medium.pieces>=8&&medium.pieces<=14);a.equal(medium.lead.length,1);
  a.match(medium.id,/^real8-/);
  await p.reload();
  a.equal((await state()).level,2);
  const afterReload=await f.selected(p);a.ok(afterReload.pieces>=8&&afterReload.pieces<=14);
  a.notEqual(afterReload.id,medium.id);a.equal(afterReload.lead.length,1);
  events.push({id:medium.id,n:medium.pieces,cues:1,outcome:'medium after growth',level:2});
  // Independent exact opponent-defense probe of a verified medium real-game mate in two.
  const duel=await page(390,740);await duel.goto(url);
  await duel.evaluate(()=>{
   const warmup=BIM_STUDIES[0].id;
   const middle=BIM_REAL_STUDIES.filter(s=>s.pieces>=8&&s.pieces<=14);
   const target=middle.find(s=>s.kind==='mate2'&&Object.values(s.answers).some(rs=>Object.keys(rs).length>1))||middle.find(s=>s.kind==='mate2');
   localStorage.setItem('bim.v5.settings',JSON.stringify({v:5,finishAdapt8:{level:2},finishRecent:[warmup],finishSeen:middle.filter(s=>s.id!==target.id).map(s=>s.id)}));
  });
  await duel.reload();await f.route(duel,'finish').tap();const mateTwo=await f.selected(duel);
  a.equal(mateTwo.kind,'mate2');a.match(mateTwo.id,/^real8-/);
  const actual=await f.solve(duel,mateTwo);a.ok(actual.defense);a.equal(actual.moves.length,3);
  a.match(actual.moves[2],/#$/);await duel.close();
  events.push({id:mateTwo.id,n:mateTwo.pieces,cues:1,defense:actual.defense,line:actual.moves,level:2});
 }else{
  a.equal((await state()).level,1,'without a medium pack, never jump straight to dense');
 }
 console.log('V8_ADAPT_OK',JSON.stringify(events));
}).catch(e=>{console.error(e);process.exitCode=1;});
