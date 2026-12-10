'use strict';
const {Chess}=require('../public/chess-engine');
const {mateNow,mateTwo,forceGain}=require('./v7-finish-proof.cjs');
const squares=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(8-(i>>3)));
const other=c=>c==='w'?'b':'w';
const head=fen=>fen.split(' ').slice(0,4).join(' ');
function transitions(study,preview){
 const b=new Chess(preview);
 if(b.turn()!==study.side&&b.isCheck())return 'forced-evasion';
 const side=b.turn(),x=new Chess(preview.replace(' '+side+' ',' '+study.side+' ')),u=new Set(Object.keys(study.answers));
 if(mateNow(x).some(m=>u.has(m)))return 'legal-update';
 if(study.kind!=='mate1'&&Object.keys(mateTwo(x,u)).length)return 'legal-update';
 if(study.kind==='material'&&Object.keys(forceGain(x,u)).length)return 'legal-update';
 return 'changes-winner';
}
const xy=s=>[s.charCodeAt(0)-97,+s[1]];
const distance=(a,b)=>{const x=xy(a),y=xy(b);return Math.max(Math.abs(x[0]-y[0]),Math.abs(x[1]-y[1]));};
function couldMove(type,from,to,side){
 const [a,b]=xy(from),[x,y]=xy(to),dx=Math.abs(x-a),dy=Math.abs(y-b);
 if(type==='k')return Math.max(dx,dy)===1;
 if(type==='n')return dx*dy===2;
 if(type==='r')return dx===0||dy===0;
 if(type==='b')return dx===dy;
 if(type==='q')return dx===0||dy===0||dx===dy;
 return dx===0&&b!==1&&b!==8&&(y-b===(side==='w'?1:-1));
}
function propose(study){
 const target=new Chess(study.fen),enemy=other(study.side),suggestions=[];
 for(const to of squares){
  const piece=target.get(to);if(piece?.color!==enemy)continue;
  for(const from of squares){
   if(target.get(from)||!couldMove(piece.type,from,to,enemy))continue;
   const previous=new Chess(study.fen);previous.remove(to);
   if(!previous.put(piece,from))continue;
   const parts=previous.fen().split(' ');
   // Study FEN clocks are canonical, not invented game histories. A quiet rollback
   // normalizes a missing prior half-move without changing the target's rule state.
   parts[1]=enemy;parts[3]='-';parts[4]=String(Math.max(0,Number(parts[4])-1));parts[5]=String(Math.max(1,Number(parts[5])-(enemy==='b'?1:0)));
   const before=new Chess(parts.join(' '));
   // The non-moving side could not have left their own king in check.
   if(new Chess(before.fen().replace(' '+enemy+' ',' '+study.side+' ')).isCheck())continue;
   const preview=before.fen();
   try{const move=before.move({from,to});if(move.captured||move.promotion||move.san.startsWith('O-O'))continue;}catch(_){continue;}
   const replay=before.fen();
   if(head(replay)!==head(study.fen)||before.isGameOver())continue;
   suggestions.push({preview,fen:replay,lead:[from+to],king:piece.type==='k',distance:distance(from,to)});
  }
 }
 return suggestions.sort((a,b)=>Number(b.king)-Number(a.king)||a.distance-b.distance||a.lead[0].localeCompare(b.lead[0]));
}
function repairStudy(study,preserve=false){
 const original=study.lead.length?transitions(study,study.preview):null;
 if(original==='changes-winner'||original==='forced-evasion'||(preserve&&original))return {...study,transition:original};
 let reserve=null;
 for(const q of propose(study)){
  const transition=transitions(study,q.preview);
  if(transition==='changes-winner'||transition==='forced-evasion'){
   return {...study,id:study.id+'-u',preview:q.preview,fen:q.fen,lead:q.lead,transition};
  }
  if(!reserve)reserve=q;
 }
 if(original)return {...study,transition:original};
 if(!reserve)return null;
 return {...study,id:study.id+'-u',preview:reserve.preview,fen:reserve.fen,lead:reserve.lead,transition:'legal-update'};
}
module.exports={repairStudy,transitions,head};
