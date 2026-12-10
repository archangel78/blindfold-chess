'use strict';
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),a=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/sol/.local/lib/node_modules/playwright');
const deck=require('../public/puzzles.js');
(async()=>{
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'bim-finish-v6-'));
 const sha='957c5a342b5167acace76e6147df66639999aebf',root=path.resolve(__dirname,'..');
 const files=['index.html','styles.css','chess-engine.js','pad.js','play-core.js','ai.js','view.js','store.js','square-run.js','puzzles.js','blind-finish.js','drills.js','game.js'];
 for(const name of files)fs.writeFileSync(path.join(work,name),execFileSync('git',['show',sha+':public/'+name],{cwd:root}));
 const b=await chromium.launch({headless:true});
 try{
  const p=await b.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await p.goto(pathToFileURL(path.join(work,'index.html')).href);
  await p.locator('[data-route=finish]').tap();
  const id=await p.evaluate(()=>JSON.parse(localStorage.getItem('bim.v5.settings')).finishLast.id);
  const puzzle=deck.find(p=>p.id===id),h=await p.locator('main h1').innerText();
  a.match(h,/Mate in one|Win material/u);a.equal(await p.getByRole('button',{name:'Hide board',exact:true}).count(),0);
  a.equal(await p.locator('main .board button').count(),64);
  const output=path.join(root,'artifacts','v7-finish');fs.mkdirSync(output,{recursive:true});
  await p.screenshot({path:path.join(output,'v6-prior-sighted-goal.png'),fullPage:true});
  const target=puzzle.validated[0];for(const s of [target.slice(0,2),target.slice(2,4)])await p.locator('[data-square="'+s+'"]').tap();
  a.equal(await p.locator('main .tactic-result').count(),1);a.equal(await p.locator('main .board').count(),1);
  await p.screenshot({path:path.join(output,'v6-prior-auto-reveal.png'),fullPage:true});
  console.log(JSON.stringify({source:sha,goal:h,hideBeforeAnswer:false,visibleSquareButtons:64,solvedInDirectBoardTaps:2,boardRenderedOnSolve:true},null,2));
 }finally{await b.close();fs.rmSync(work,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
