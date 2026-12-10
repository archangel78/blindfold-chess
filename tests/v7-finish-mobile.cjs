'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const f=require('./finish-v8-support.cjs');
const output=path.resolve(__dirname,'../artifacts/v8-finish');fs.mkdirSync(output,{recursive:true});
const open=(p,url)=>p.goto(url).then(()=>f.route(p,'finish').tap());
const empty=async p=>{a.equal(await p.locator('main .board,.square,[data-square]').count(),0);a.equal(await p.locator('main input,main textarea').count(),0);};
async function shot(p,name){
 a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
 await p.screenshot({path:path.join(output,name+'.png'),fullPage:true,animations:'disabled'});
}
const buttons=async p=>p.locator('main button:visible').allTextContents();
f.exercise(async({url,page})=>{
 const p=await page();
 await p.context().tracing.start({screenshots:true,snapshots:true});
 await open(p,url);
 const first=await f.selected(p);
 a.equal(first.id,'study7-mate1-14');
 a.equal(await p.locator('main .board .piece').count(),4);
 a.equal(await p.locator('#finish-clock').count(),0);
 a.match(await p.locator('main').innerText(),/Once the board hides, picture Black’s move and find your reply/);
 a.doesNotMatch(await p.locator('main').innerText(),/mate in|win material/i);
 await shot(p,'360-study');
 await f.action(p,'finish-study-done').tap();await empty(p);
 a.match(await p.locator('.finish-cue').innerText(),/Black played:\s*Kh6/);
 a.equal(await p.locator('.move-draft').innerText(),'Choose a piece');
 a.equal(await f.compose(p,'submit').isDisabled(),true);
 const actual=new f.Chess(first.fen), prior=new f.Chess(first.preview.replace(' b ',' w '));
 a.equal(f.apply(prior,'e1h4').san,'Qh4+');a.equal(prior.move('Kxh4').captured,'q');
 await f.touchMove(p,f.apply(actual,'e1h4'));
 await empty(p);a.equal(await f.result(p).getAttribute('data-result'),'blind');
 const result=await f.result(p).innerText();
 a.match(result,/Checkmate![\s\S]*Your first blind solve/);a.doesNotMatch(result,/Qh4|Kh6/);
 a.deepEqual(await buttons(p),['Next puzzle','Review']);
 a.equal(await p.locator('.finish-emblem').evaluate(e=>getComputedStyle(e).animationName),'none');
 a.equal(await p.locator('.finish-emblem').evaluate(e=>getComputedStyle(e).width),'60px');
 await shot(p,'360-result-blind-reduced-motion');
 const nextBox=await f.action(p,'finish-next').boundingBox();
 a.ok(nextBox.y+nextBox.height<=710,'primary next fits the first phone screen');
 const record=await f.records(p);a.equal(record[first.id],0);
 await f.action(p,'finish-review').tap();await empty(p);
 a.match(await p.locator('dialog').innerText(),/Opponent[\s\S]*Kh6[\s\S]*You[\s\S]*Qh4#/);
 await f.action(p,'finish-show-result').tap();a.equal(await p.locator('dialog .board').count(),1);
 await shot(p,'360-review-optional-board');
 await f.action(p,'finish-show-result').tap();await empty(p);
 await f.action(p,'finish-hide-peek').tap();await empty(p);
 a.equal(await f.action(p,'finish-review').evaluate(e=>document.activeElement===e),true);
 a.deepEqual(await f.records(p),record);
 await p.evaluate(()=>document.documentElement.style.fontSize='200%');await shot(p,'360-result-200-percent');
 await p.context().tracing.stop({path:path.join(output,'v8-finish-phone.zip')});
 await p.close();

 const assist=await page(390,740,'no-preference');
 await open(assist,url);const assisted=await f.selected(assist);
 await f.solve(assist,assisted,{help:true});
 a.match(await f.result(assist).innerText(),/Checkmate![\s\S]*Solved with help/);
 a.equal(await assist.locator('.finish-emblem').evaluate(e=>getComputedStyle(e).animationName),'finish-award');
 a.deepEqual(await f.records(assist),{});a.deepEqual(await buttons(assist),['Next puzzle','Review']);
 await shot(assist,'390-assisted-result');
 await assist.close();

 const repair=await page();
 await open(repair,url);await f.action(repair,'finish-study-done').tap();
 await f.touchMove(repair,f.apply(new f.Chess(first.fen),'e1e2'));
 a.match(await repair.locator('.pad-note').innerText(),/not the winning one/);
 a.equal((await f.settings(repair)).finishAdapt8,undefined,'wrong legal move alone must not count as struggle');
 await f.action(repair,'finish-replay').tap();
 a.match(await repair.locator('.board').getAttribute('aria-label'),/Black king on h5/);
 a.match(await repair.locator('main').innerText(),/This is practice/);
 await f.action(repair,'finish-study-done').tap();await empty(repair);
 await f.touchMove(repair,f.apply(new f.Chess(first.fen),'e1h4'));
 a.equal(await f.result(repair).getAttribute('data-result'),'help');
 a.deepEqual(await f.records(repair),{});
 a.equal((await f.settings(repair)).finishAdapt8.history.length,1,'replay cannot double count help');
 await repair.close();

 for(const [misses,signal] of [[['e1e2','e1e2','e1e3'],'blind'],[['e1e2','e1e3','e1e4'],'help']]){
  const guesses=await page();await open(guesses,url);await f.action(guesses,'finish-study-done').tap();
  await f.touchMove(guesses,{piece:'q',from:'e1',to:'a2'});
  a.match(await guesses.locator('.pad-note').innerText(),/Not a legal move/);
  for(const m of misses){
   await f.touchMove(guesses,f.apply(new f.Chess(first.fen),m));
   a.match(await guesses.locator('.pad-note').innerText(),/not the winning one/);
  }
  a.equal((await f.settings(guesses)).finishAdapt8,undefined,'we do not lower difficulty mid-attempt');
  await f.touchMove(guesses,f.apply(new f.Chess(first.fen),'e1h4'));
  a.equal(await f.result(guesses).getAttribute('data-result'),'blind','a solved blind position earned its credit');
  a.equal((await f.records(guesses))[first.id],0);
  a.equal((await f.settings(guesses)).finishAdapt8.history[0].kind,signal,'only distinct losing legal guesses affect the next challenge');
  await guesses.close();
 }

 const resume=await page();
 await open(resume,url);const before=await f.selected(resume);
 await f.action(resume,'finish-study-done').tap();
 await f.compose(resume,'piece','q').tap();await f.compose(resume,'char','h').tap();await f.compose(resume,'char','4').tap();
 await resume.goBack();a.match(await f.route(resume,'finish').innerText(),/Position in progress/);
 await f.route(resume,'finish').tap();a.equal((await f.selected(resume)).id,before.id);await empty(resume);
 a.equal(await resume.locator('.move-draft').innerText(),'Queen to h4');
 await f.compose(resume,'submit').tap();a.equal(await f.result(resume).getAttribute('data-result'),'blind');
 await resume.close();

 const exposure=await page(390,740);
 await exposure.addInitScript(()=>{
  if(!localStorage.getItem('bim.v5.settings'))localStorage.setItem('bim.v5.settings','{"v":5,"finishHelp":3,"finishClockOptIn":true}');
  let hidden=false;Object.defineProperty(document,'hidden',{get:()=>hidden});
  window.__setPageHidden=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'));};
 });
 await exposure.goto(url);await exposure.clock.install();await f.route(exposure,'finish').tap();
 a.equal(await exposure.locator('#finish-clock').innerText(),'2 s');
 await exposure.clock.runFor(500);
 await exposure.evaluate(()=>BIM_FINISH.setSettingsOpen(true));await exposure.clock.runFor(3000);
 a.equal(await exposure.locator('main h1').innerText(),'Study the board');
 await exposure.evaluate(()=>BIM_FINISH.setSettingsOpen(false));await exposure.clock.runFor(200);
 await exposure.evaluate(()=>window.__setPageHidden(true));await exposure.clock.runFor(4000);
 a.equal(await exposure.locator('main h1').innerText(),'Study the board');
 await exposure.evaluate(()=>window.__setPageHidden(false));await exposure.clock.runFor(700);
 a.equal(await exposure.locator('main h1').innerText(),'Study the board');
 await exposure.clock.runFor(900);await empty(exposure);await exposure.close();
 console.log('V8_FINISH_MOBILE_OK: Qh4 counterfactual, two actions without notation or board, accessible intentional review, real assisted credit, recovery, draft persistence, timed exposure pause, motion modes and 200% reflow.');
}).catch(e=>{console.error(e);process.exitCode=1;});
