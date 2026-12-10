'use strict';
const {Chess}=require('../public/chess-engine');
const {mateNow,mateTwo,forceGain}=require('./v7-finish-proof.cjs');
const {head}=require('./v7-finish-retrograde.cjs');
const squares=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(8-(i>>3)));
const other=c=>c==='w'?'b':'w';
const who=(fen,color)=>{const p=fen.split(' ');p[1]=color;return p.join(' ');};
const move=(b,u)=>b.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const qty=fen=>fen.split(' ')[0].replace(/[^kqrbnp]/gi,'').length;
function noTacticalWin(board,kind){
 if(board.isGameOver()||mateNow(board).length)return false;
 if(kind==='mate1')return true;
 if(Object.keys(mateTwo(board)).length)return false;
 return kind==='mate2'||Object.keys(forceGain(board)).length===0;
}
function fromBase(p){
 if(qty(p.preview)>7||p.lead.length!==1||p.transition==='legal-update')return null;
 const roots=[...new Set(Object.keys(p.answers).map(u=>u.slice(0,2)))];
 if(roots.length!==1)return null; // Every acceptable opening uses the piece moved in the added cue.
 const [to]=roots,one=new Chess(p.preview),piece=one.get(to);
 if(piece?.color!==p.side||!['q','r','b','n'].includes(piece.type))return null;
 const opt=[];
 for(const from of squares){
  if(one.get(from))continue;
  const early=new Chess(p.preview);early.remove(to);if(!early.put(piece,from))continue;
  const fields=early.fen().split(' ');
  fields[1]=p.side;fields[3]='-';fields[4]=String(Math.max(0,Number(fields[4])-1));fields[5]=String(Math.max(1,Number(fields[5])-(p.side==='b'?1:0)));
  const preview=new Chess(fields.join(' '));
  // The player is not starting under check, and the opponent who just moved did not leave their own king in check.
  if(preview.isCheck()||new Chess(who(preview.fen(),other(p.side))).isCheck())continue;
  const start=preview.fen(),first=from+to;
  try{move(preview,first);}catch(_){continue;}
  if(head(preview.fen())!==head(p.preview))continue;
  let reply;try{reply=move(preview,p.lead[0]);}catch(_){continue;}
  if(head(preview.fen())!==head(p.fen))continue;
  const missed=new Chess(who(start,other(p.side)));
  try{if(move(missed,p.lead[0]).san!==reply.san)continue;}catch(_){continue;}
  // Even with the real second cue applied, forgetting the first must remove this tactic.
  if(!noTacticalWin(missed,p.kind))continue;
  opt.push({...p,id:p.id+'-line2',base:p.id,preview:start,fen:preview.fen(),lead:[first,...p.lead]});
 }
 return opt[0]||null;
}
function makeLong(studies){
 const all=studies.map(fromBase).filter(Boolean);
 // Up to six per tactic keeps the optional queue focused on small, distinct structures.
 const curated=[];
 for(const p of all){
  const kind=curated.filter(x=>x.kind===p.kind);
  if(kind.length>=6||kind.filter(x=>x.flavor===p.flavor).length>=2)continue;
  curated.push(p);
 }
 return curated;
}
module.exports={fromBase,makeLong,noTacticalWin,who,qty,move};
