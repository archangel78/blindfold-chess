'use strict';
const a=require('node:assert/strict'),f=require('./finish-v8-support.cjs');
f.exercise(async({url,page})=>{
 const p=await page(360,710);
 await p.addInitScript(()=>{Math.random=()=>.002;});await p.goto(url);
 const route=k=>f.route(p,k),act=k=>f.action(p,k);
 const progress=p.locator('.settings-block').filter({has:p.getByRole('heading',{name:'Your progress',exact:true})});
 const assertBlank=async()=>a.equal(await p.locator('main .board').count(),0);
 await route('settings').tap();a.match(await progress.innerText(),/Positions solved without looking: 0/);
 await p.goBack();await route('finish').tap();const first=await f.selected(p);
 a.equal(await p.locator('#finish-clock').count(),0);
 await f.solve(p,first);await assertBlank();a.deepEqual(await f.records(p),{[first.id]:0});
 await act('finish-review').tap();await assertBlank();
 a.equal(await p.getByRole('dialog',{name:'Review position',exact:true}).count(),1);
 await act('finish-show-result').tap();a.equal(await p.locator('dialog .board').count(),1);
 await act('finish-hide-peek').tap();await assertBlank();
 a.deepEqual(await f.records(p),{[first.id]:0});
 await act('finish-next').tap();const next=await f.selected(p);a.match(next.id,/^real8-/);
 await f.solve(p,next,{help:true});await assertBlank();
 a.notEqual(next.id,first.id);a.deepEqual(await f.records(p),{[first.id]:0});
 await p.goto(url);await route('settings').tap();a.match(await progress.innerText(),/Positions solved without looking: 1/);
 const dedupe=await p.evaluate(first=>BIM_FINISH.recordsSummary({
  [first]:0,[first+'-line2']:0,[BIM_REAL_STUDIES[0].id]:0,'legacy-v6':3,'bogus-line2':1
 }),first.id);
 a.deepEqual(dedupe,{total:2,twoMoves:1});
 console.log('V8_RECORDS_LIVE_OK: no automatic board, post-solve review retains credit, real-game assisted round does not count, real and authored records coexist.');
}).catch(e=>{console.error(e);process.exit(1)});
