'use strict';
const files='abcdefgh',weights={k:0,q:9,r:5,b:3,n:3,p:1};
const pos=i=>files[i&7]+(8-(i>>4)), key=m=>pos(m.from)+pos(m.to)+(m.promotion||'');
const sorted=list=>list.slice().sort((a,b)=>key(a).localeCompare(key(b)));
const after=(b,m,fn)=>{b._makeMove(m);try{return fn();}finally{b._undoMove();}};
const raw=(b,u)=>b._moves().find(m=>key(m)===u);
function mateNow(b){
 return sorted(b._moves()).filter(m=>after(b,m,()=>b.isCheck()&&b._moves().length===0)).map(key);
}
function mateTwo(b,only=null){
 const result={};
 for(const first of sorted(b._moves())){
  if(only&&!only.has(key(first)))continue;
  const proved=after(b,first,()=>{
   const defenses=sorted(b._moves());if(!defenses.length)return null;
   const replies={};
   for(const defense of defenses){
    const wins=after(b,defense,()=>mateNow(b));
    if(!wins.length)return null;
    replies[key(defense)]=wins;
   }
   return replies;
  });
  if(proved)result[key(first)]=proved;
 }
 return result;
}
const material=(b,side)=>b._board.reduce((a,p)=>a+(p?(p.color===side?1:-1)*weights[p.type]:0),0);
function forceGain(b,only=null){
 const side=b.turn(),base=material(b,side), answer={};
 const gain=()=>material(b,side)-base;
 for(const first of sorted(b._moves())){
  if(only&&!only.has(key(first)))continue;
  const rule=after(b,first,()=>{
   const responses=sorted(b._moves());if(!responses.length)return null;
   // An immediate secured capture has already passed every reply in the position.
   if(gain()>=2&&responses.every(reply=>after(b,reply,()=>gain()>=2)))return {gain:Math.min(...responses.map(reply=>after(b,reply,gain))),replies:null};
   // Forcing checks or captures: opponent's best reply may not be the obvious recapture.
   if(!b.isCheck()&&!first.captured&&!first.promotion)return null;
   const table={};
   for(const response of responses){
    const wins=after(b,response,()=>{
     const outcomes=[];
     for(const ours of sorted(b._moves()).filter(x=>x.captured||x.promotion)){
      const floor=after(b,ours,()=>{
       const guards=sorted(b._moves());
       // Don't call a stalemate a material victory.
       if(!guards.length)return b.isCheck()?99:-99;
       return Math.min(gain(),...guards.map(back=>after(b,back,gain)));
      });
      if(floor>=2)outcomes.push([key(ours),floor]);
     }
     if(gain()>=2&&outcomes.length===0)return null;
     return outcomes;
    });
    if(!wins?.length)return null;
    table[key(response)]=wins;
   }
   return {gain:Math.min(...Object.values(table).map(arr=>Math.max(...arr.map(x=>x[1])))),replies:table};
  });
  if(rule)answer[key(first)]=rule;
 }
 return answer;
}
function bestDefense(chess,replies){
 const side=chess.turn();
 const listed=Object.entries(replies).map(([u,wins])=>{
  const move=raw(chess,u);if(!move)throw Error('Defense is not legal: '+u);
  const mate=typeof wins[0]==='string';
  const yieldToPlayer=mate?0:Math.max(...wins.map(x=>x[1]));
  const givesCheck=after(chess,move,()=>chess.isCheck());
  return {u,n:wins.length,yieldToPlayer,givesCheck,capture:weights[move.captured]||0,side};
 });
 return listed.sort((a,b)=>a.yieldToPlayer-b.yieldToPlayer||a.n-b.n||Number(b.givesCheck)-Number(a.givesCheck)||b.capture-a.capture||a.u.localeCompare(b.u))[0]?.u;
}
module.exports={after,pos,key,raw,mateNow,mateTwo,forceGain,bestDefense,material};
