'use strict';
// Board in Mind V8: small, offline pack from the CC0 Lichess game-puzzle export.
// The generator is build-time only. It keeps the real pre-move FEN, never
// retrofits a plausible earlier position, and independently proves each tactic.
const fs=require('node:fs'),path=require('node:path');
const {Chess}=require('../public/chess-engine.js');
const {mateNow,mateTwo,forceGain}=require('./v7-finish-proof.cjs');
const {transitions,head}=require('./v7-finish-retrograde.cjs');
const selectedFile=path.resolve(__dirname,'../data/v8-finish-real-selected.csv');
const deckFile=path.resolve(__dirname,'../public/finish-real-studies.js');
const kinds=['mate1','mate2','material'];
const caps=[[7,3,5],[6,4,7],[4,4,6],[2,3,4]];
const motifNames={
 anastasiaMate:"Anastasia’s mate",arabianMate:'Arabian mate',backRankMate:'Back-rank mate',
 bodenMate:"Boden’s mate",doubleBishopMate:'Two-bishop mate',dovetailMate:'Dovetail mate',
 hookMate:'Hook mate',smotheredMate:'Smothered mate',promotion:'Promotion',
 underPromotion:'Underpromotion',doubleCheck:'Double check',discoveredAttack:'Discovered attack',
 fork:'Fork',pin:'Pin',skewer:'Skewer',deflection:'Deflection',attraction:'Attraction',
 interference:'Interference',clearance:'Clearance',trappedPiece:'Trapped piece',sacrifice:'Sacrifice',
 quietMove:'Quiet move',capturingDefender:'Remove the defender',hangingPiece:'Loose piece'
};
const materials=new Set(Object.keys(motifNames).filter(k=>!k.endsWith('Mate')));
const uci=/^[a-h][1-8][a-h][1-8][nbrq]?$/;
function row(line){
 // Selected columns contain fixed atoms: FEN, UCI tokens, numerics, tags and
 // an official game URL. Later optional CSV columns are never read here.
 const [sourceId,fen,rawMoves,rating,dev,pop,plays,rawTags,rawURL]=line.split(',',9);
 const game=rawURL?.match(/^https:\/\/lichess\.org\/(?:game\/)?([a-zA-Z0-9]{8})(?:\/(?:white|black))?(?:#\d+)?$/i);
 if(!/^[A-Za-z0-9]{5}$/.test(sourceId)||!game||!fen?.match(/^[rnbqkpRNBQKP1-8/]+ [wb] /))return;
 const moves=rawMoves.split(' '),tags=rawTags.split(' '),pieces=fen.split(' ')[0].replace(/[^a-z]/ig,'').length;
 const kind=tags.includes('mateIn1')?'mate1':tags.includes('mateIn2')?'mate2':tags.includes('mate')?null:'material';
 const band=pieces<=8?0:pieces<=13?1:pieces<=18?2:3;
 const goodKind=kind==='material'?moves.length>=2&&moves.length<=4&&tags.some(t=>materials.has(t)):kind==='mate1'?moves.length===2:moves.length===4;
 if(!kind||!goodKind||pieces<4||pieces>24||!moves.every(m=>uci.test(m))||+rating<650||+rating>1530||+dev>110||+pop<84||+plays<180)return;
 return {sourceId,sourceGame:game[1],fen,moves,tags,pieces,band,kind,rating:+rating,pop:+pop,plays:+plays,line};
}
function legal(board,u){
 return board.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
}
function motif(x,m){
 const fromTags=Object.keys(motifNames).find(t=>x.tags.includes(t));
 if(fromTags)return motifNames[fromTags];
 return ({b:'Bishop finish',n:'Knight finish',p:'Pawn finish',k:'King approach',q:'Queen finish',r:'Rook finish'})[m.piece];
}
function prove(x){
 const b=new Chess(x.fen);
 const preview=b.fen(),lead=[x.moves[0]];
 // Deliberately keep the actual game move. We never manufacture or prepend
 // a move to qualify a candidate whose lead-in does not change the tactic.
 const heldInCheck=b.isCheck();
 if(heldInCheck)return; // This pack uses strict counterfactuals, not evasion alone.
 legal(b,lead[0]);const side=b.turn();
 const target=b.fen();
 const supplied=x.moves[1],only=new Set([supplied]);
 const initial=b.moves({verbose:true}).find(m=>m.from+m.to+(m.promotion||'')===supplied);
 if(!initial)return;
 // Source continuation must itself replay in the exact game-derived position.
 const replay=new Chess(target);for(const u of x.moves.slice(1))legal(replay,u);
 let answers;
 if(x.kind==='mate1'){
  if(!replay.isCheckmate())return;
  answers=Object.fromEntries(mateNow(b).map(u=>[u,null]));
 }else if(x.kind==='mate2'){
  if(!replay.isCheckmate()||mateNow(b).length||!Object.hasOwn(mateTwo(b,only),supplied))return;
  answers=mateTwo(b);
 }else{
  if(mateNow(b).length||Object.keys(mateTwo(b)).length)return;
  if(!Object.hasOwn(forceGain(b,only),supplied))return;
  answers=forceGain(b);
  // Avoid one-click trivialities when the advertised tactical reward only
  // appears as an equivalent exchange, or the entire board offers too many
  // loosely related accepted moves.
  if(answers[supplied]?.gain<2||Object.keys(answers).length>6)return;
 }
 if(!Object.hasOwn(answers,supplied))return;
 const trial={id:'real8-'+x.sourceId,kind:x.kind,rank:x.kind==='mate2'||x.pieces>=12?2:x.pieces<=7?0:1,flavor:motif(x,initial),side,preview,fen:target,lead,answers,
   pieces:x.pieces,sourceRating:x.rating,sourceId:x.sourceId,sourceGame:x.sourceGame};
 // Check the earlier board with the imminent player's turn; an accepted
 // opener cannot already solve the same objective. Evasions don't qualify
 // as a substitute for that counterfactual in this real-game pack.
 const transition=transitions(trial,preview);
 if(transition!=='changes-winner')return;
 return {...trial,transition};
}
function compile(list){
 const seen=new Set(),games=new Set();
 return list.map(x=>{
  const p=prove(x); if(!p)throw Error('Failed puzzle proof: '+x.sourceId);
  if(seen.has(head(p.fen))||games.has(p.sourceGame))throw Error('Reused final position or game: '+x.sourceId);
  seen.add(head(p.fen));games.add(p.sourceGame);return p;
 });
}
const originalHeader='PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl';
function read(input){
 const lines=fs.readFileSync(input,'utf8').trimEnd().split('\n');
 if(!lines.shift()?.startsWith(originalHeader))throw Error('Unexpected Lichess schema: '+input);
 return lines.map(l=>row(l)).filter(Boolean);
}
function select(input){
 const rows=read(input),found=[],seen=new Set(),games=new Set(),counts=caps.map(c=>c.map(()=>0));
 const style=new Map();
 const score=x=>x.pop*3+Math.min(27,Math.log2(x.plays)*1.7)-Math.abs(x.rating-1000)/25+Number(x.tags.some(t=>materials.has(t)&&t!=='hangingPiece'))*3;
 let checks=0;
 for(let band=0;band<caps.length;band++){
  for(let kind=0;kind<kinds.length;kind++){
   const candidates=rows.filter(x=>x.band===band&&x.kind===kinds[kind]).sort((a,b)=>score(b)-score(a)||a.sourceId.localeCompare(b.sourceId));
   for(const x of candidates){
    const figure=x.fen.split(' ')[1]==='w'?'b':'w';
    if(games.has(x.sourceGame))continue;
    if(found.filter(y=>y.band===band&&y.kind===x.kind&&y.p.side===figure).length>=Math.ceil(caps[band][kind]*.65))continue;
    const p=prove(x);checks++;
    if(!p||seen.has(head(p.fen)))continue;
    const k=band+':'+p.flavor;
    if((style.get(k)||0)>=3)continue;
    style.set(k,(style.get(k)||0)+1);seen.add(head(p.fen));games.add(p.sourceGame);found.push({...x,p});counts[band][kind]++;
    if(counts[band][kind]>=caps[band][kind])break;
   }
  }
 }
 if(found.length<38||counts[1].reduce((a,b)=>a+b,0)<10||counts[2].reduce((a,b)=>a+b,0)<10)throw Error('Insufficient bridge studies: '+JSON.stringify(counts));
 fs.mkdirSync(path.dirname(selectedFile),{recursive:true});
 fs.writeFileSync(selectedFile,originalHeader+'\n'+found.map(x=>x.line.split(',',9).join(',')).join('\n')+'\n');
 console.log('Dataset selection',JSON.stringify({analyzed:checks,counts,selected:found.length}));
}
const selectInput=process.argv[2]==='--select'?process.argv[3]:null;
if(selectInput)select(selectInput);
const selected=read(selectedFile);
const deck=compile(selected);
const script='/* Real-game Blind Finish positions from the CC0 Lichess puzzle export. Rebuild: node scripts/v8-finish-real.cjs. See data/V8-REAL-PUZZLES.md. */\n'+
 'const BIM_REAL_STUDIES = '+JSON.stringify(deck,null,1)+';\n'+
 'if(typeof module==="object")module.exports=BIM_REAL_STUDIES;\n';
if(process.argv.includes('--check')){
 if(fs.readFileSync(deckFile,'utf8')!==script)throw Error('Real deck differs from independently verified output.');
}else fs.writeFileSync(deckFile,script);
console.log('REAL_DECK_PROOF_OK '+JSON.stringify({total:deck.length,kinds:Object.fromEntries(kinds.map(k=>[k,deck.filter(p=>p.kind===k).length])),pieces:[Math.min(...deck.map(p=>p.pieces)),Math.max(...deck.map(p=>p.pieces))],flavors:new Set(deck.map(p=>p.flavor)).size}));
