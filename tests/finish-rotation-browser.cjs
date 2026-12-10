'use strict';
const a=require('node:assert/strict'),f=require('./finish-v8-support.cjs');
f.exercise(async({url,page})=>{
 const p=await page(390,740);
 await p.addInitScript(()=>{let seed=82711;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);});
 await p.goto(url);const button=f.route(p,'finish');await button.tap();
 const pool=await p.evaluate(()=>[...BIM_STUDIES,...(typeof BIM_REAL_STUDIES==='undefined'?[]:BIM_REAL_STUDIES)].filter(s=>
  s.rank<2&&s.lead.length===1&&['changes-winner','forced-evasion'].includes(s.transition)&&s.preview.split(' ')[0].replace(/[^kqrbnp]/gi,'').length<=7
 ).map(s=>s.id));
 const used=[];
 for(let i=0;i<pool.length+6;i++){
  if(i===17){await p.goBack();await button.tap();}
  else if(i>0)await f.action(p,'finish-next').tap();
  const q=await f.selected(p);
  a.ok(pool.includes(q.id));a.equal(q.lead.length,1);used.push(q);
 }
 const front=used.slice(0,pool.length),notAlternating=front.slice(0,22).some((x,i)=>i&&front[i-1].kind===x.kind);
 a.equal(new Set(front.map(x=>x.id)).size,pool.length);a.equal(notAlternating,true);
 for(let j=pool.length;j<used.length;j++)a.ok(!used.slice(j-10,j).some(x=>x.id===used[j].id));
 a.equal(new Set(front.map(x=>x.side)).size,2);
 console.log('V8_ROTATION_OK',pool.length,'unique before reshuffle, persistent on Back, no predictable alternation, recent-10 avoided.');
}).catch(e=>{console.error(e);process.exitCode=1;});
