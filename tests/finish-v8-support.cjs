'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/home/sol/.local/lib/node_modules/playwright');
const {Chess}=require('../public/chess-engine');
const pub=path.resolve(__dirname,'../public');
const script=/^\w[\w-]+\.(js|css|html)$/;
const v8=()=>{
 const html=fs.readFileSync(path.join(pub,'index.html'),'utf8');
 const styles=html.includes('finish-reward.css')?html:html.replace('</head>','<link rel="stylesheet" href="finish-reward.css"></head>');
 return !process.env.BIM_REAL_STUDIES||styles.includes('finish-real-studies.js')?styles:
  styles.replace('<script src="blind-finish.js" defer></script>','<script src="finish-real-studies.js" defer></script><script src="blind-finish.js" defer></script>');
};
async function exercise(run){
 const server=http.createServer((q,r)=>{
  const file=new URL(q.url,'http://local/').pathname.split('/').at(-1)||'index.html';
  if(!script.test(file)){r.writeHead(404).end();return;}
  const f=file==='finish-real-studies.js'&&process.env.BIM_REAL_STUDIES?process.env.BIM_REAL_STUDIES:path.join(pub,file);
  if(!fs.existsSync(f)){r.writeHead(404).end();return;}
  const ext=file.split('.').at(-1);r.writeHead(200,{'Content-Type':{js:'application/javascript',css:'text/css',html:'text/html; charset=utf-8'}[ext]});
  r.end(file==='index.html'?v8():fs.readFileSync(f));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/';
 const b=await chromium.launch({headless:true});const errors=[],other=[];
 const page=async(width=360,height=710,reducedMotion='reduce')=>{
  const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(new URL(r.url()).origin!==new URL(url).origin)other.push(r.url());});
  return p;
 };
 try{await run({url,page});a.deepEqual(errors,[]);a.deepEqual(other,[]);}
 finally{await b.close();server.close();}
}
const action=(p,k)=>p.locator('[data-click="'+k+'"]');
const route=(p,k)=>p.locator('[data-route="'+k+'"]');
const compose=(p,k,v)=>p.locator('[data-compose="'+k+'"]'+(v?'[data-value="'+v+'"]':''));
const result=p=>p.locator('.tactic-result');
const records=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('bim.v5.records')||'{}').puzzles||{});
const settings=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('bim.v5.settings')));
const selected=p=>p.evaluate(()=>{
 const id=JSON.parse(localStorage.getItem('bim.v5.settings')).finishLast.id;
 const all=[...BIM_STUDIES,...BIM_LONG_STUDIES,...(typeof BIM_REAL_STUDIES==='undefined'?[]:BIM_REAL_STUDIES)];
 const x=all.find(o=>o.id===id);
 return {...x,pieces:x.preview.split(' ')[0].replace(/[^kqrbnp]/gi,'').length};
});
const apply=(b,u)=>b.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const key=m=>m.from+m.to+(m.promotion||'');
async function touchMove(p,m){
 await compose(p,'piece',m.piece).tap();
 for(const c of m.to)await compose(p,'char',c).tap();
 await compose(p,'submit').tap();
 const ask=p.locator('.move-prompt');
 if(await ask.count()){
  const text=await ask.innerText(), fields=text.includes('starting square')?m.from:text.includes('file')?m.from[0]:m.from[1];
  for(const c of fields)await compose(p,'char',c).tap();
  await compose(p,'submit').tap();
 }
 if(m.promotion)await p.locator('[data-promo="'+m.promotion+'"]').tap();
}
async function solve(p,s,{help=false,preferShort=false}={}){
 const b=new Chess(s.fen);
 const target=u=>s.kind==='material'&&!s.answers[u]?.replies;
 const keys=Object.keys(s.answers);
 const first=(preferShort?keys.find(target):null)||keys[0];
 const cues=s.lead.map((u,i)=>{
  const prior=new Chess(s.preview);for(const v of s.lead.slice(0,i))apply(prior,v);
  return apply(prior,u).san;
 });
 await action(p,'finish-study-done').tap();
 const hidden=await p.locator('.finish-cue').innerText();
 for(const san of cues)a.ok(hidden.includes(san),'SAN '+san+' in '+hidden);
 a.equal(await p.locator('main .board').count(),0);
 if(help){
  await action(p,'finish-peek').tap();
  a.equal(await p.locator('dialog .board').count(),1);
  await action(p,'finish-hide-peek').tap();
 }
 await touchMove(p,apply(b,first));
 let defense=null;
 if(await result(p).count()===0){
  a.match(await p.locator('main h1').innerText(),/Find the finish/);
  a.equal(await p.locator('main .board').count(),0);
  const line=s.kind==='mate2'?s.answers[first]:s.answers[first].replies;
  const reply=(await p.locator('.finish-cue .san').innerText()).trim();
  defense=b.move(reply);
  const fin=line[key(defense)][0];
  await touchMove(p,apply(b,typeof fin==='string'?fin:fin[0]));
 }
 const stage=await result(p).getAttribute('data-result');
 a.equal(stage,help?'help':'blind');
 a.equal(await p.locator('main .board').count(),0);
 return {id:s.id,moves:b.history(),defense:defense?.san??null,stage};
}
module.exports={exercise,action,route,compose,result,records,settings,selected,apply,touchMove,solve,Chess};
