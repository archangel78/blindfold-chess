/* Touch-first legal move composer, shared by Play and Blind Finish. */
const BIM_MOVE=(function(){
  'use strict';
  const files='abcdefgh', ranks='12345678';
  const kinds=[['p','Pawn'],['n','Knight'],['b','Bishop'],['r','Rook'],['q','Queen'],['k','King']];
  const labels=Object.fromEntries(kinds);
  const cell=()=>({file:'',rank:''});
  const make=(defaultPiece='p')=>({piece:defaultPiece,defaultPiece,dest:cell(),origin:cell(),ask:null,order:[]});
  const square=s=>s?.file&&s?.rank?s.file+s.rank:'';
  const partial=s=>(s.file||'·')+(s.rank||'·');
  const field=c=>/^[a-h]$/.test(c)?'file':/^[1-8]$/.test(c)?'rank':null;
  function clearOrigin(s){
    s.ask=null;s.origin=cell();s.order=s.order.filter(x=>x[0]!=='origin');
  }
  function ask(s,need){
    if(s.ask===need)return;
    clearOrigin(s);s.ask=need;
  }
  function put(s,slot,c){
    const part=field(c);if(!part)return false;
    if(slot==='origin'&&s.ask!=='square'&&s.ask!==part)return false;
    s[slot][part]=c;
    s.order=s.order.filter(e=>e[0]!==slot||e[1]!==part);
    s.order.push([slot,part]);return true;
  }
  function input(s,action,value=''){
    if(action==='piece'){
      if(!Object.hasOwn(labels,value))return false;
      if(value!==s.piece)clearOrigin(s);
      s.piece=value;return true;
    }
    if(action==='char')return put(s,s.ask?'origin':'dest',value);
    if(action==='square'&&/^[a-h][1-8]$/.test(value)){
      if(s.ask){if(s.ask==='square'){put(s,'origin',value[0]);put(s,'origin',value[1]);}else put(s,'origin',value[s.ask==='file'?0:1]);}
      else{put(s,'dest',value[0]);put(s,'dest',value[1]);}
      return true;
    }
    if(action==='edit'){clearOrigin(s);return true;}
    if(action==='clear'){Object.assign(s,make(s.defaultPiece));return true;}
    if(action==='back'){
      if(s.order.length){
        const [slot,part]=s.order.at(-1);
        if(s.ask&&slot==='dest'){clearOrigin(s);return true;}
        s.order.pop();s[slot][part]='';
      } else if(s.ask)clearOrigin(s);
      return true;
    }
    return false;
  }
  function ready(s){
    return !!labels[s.piece]&&!!square(s.dest)&&(!s.ask||(s.ask==='square'?!!square(s.origin):!!s.origin[s.ask]));
  }
  function resolve(chess,s,promotion){
    if(!ready(s))return {kind:'idle'};
    const list=chess.moves({verbose:true}).filter(m=>m.piece===s.piece&&m.to===square(s.dest));
    if(!list.length)return {kind:'illegal'};
    const froms=[...new Set(list.map(m=>m.from))];
    if(!s.ask&&froms.length>1){
      const unique=i=>new Set(froms.map(x=>x[i])).size===froms.length;
      return {kind:'ambiguous',need:unique(0)?'file':unique(1)?'rank':'square'};
    }
    const accepted=s.ask?list.filter(m=>(!s.origin.file||m.from[0]===s.origin.file)&&(!s.origin.rank||m.from[1]===s.origin.rank)):list;
    if(!accepted.length)return {kind:'illegal'};
    if(accepted[0].promotion&&!promotion)return {kind:'promotion'};
    const move=promotion?accepted.find(m=>m.promotion===promotion):accepted[0];
    return move?{kind:'move',move}:{kind:'illegal'};
  }
  const dis=locked=>locked?' disabled':'';
  const btn=(action,value,label,cls,attrs='')=>'<button type="button" class="'+cls+'" data-compose="'+action+'"'+(value?' data-value="'+value+'"':'')+attrs+'>'+label+'</button>';
  function pad(chars,key,label,s,locked){
    const cellValue=(s.ask?s.origin:s.dest)[key];
    return '<div class="pad-keys" role="group" aria-label="'+label+'">'+[...chars].map(c=>btn('char',c,c,'pad-key',dis(locked)+' aria-pressed="'+(c===cellValue)+'"')).join('')+'</div>';
  }
  function render(s,{grid=false,locked=false,notice='',promotion=false}={}){
    const V=BIM_VIEW;
    if(promotion)return '<div class="move-entry pad promote" role="group" aria-label="Promotion"><strong>Choose a promotion</strong><div class="action-row">'+[['q','Queen'],['r','Rook'],['b','Bishop'],['n','Knight']].map(([k,n])=>'<button type="button" class="'+(k==='q'?'primary':'outline')+'" data-promo="'+k+'">'+n+'</button>').join('')+btn('cancel','','Cancel','flat')+'</div></div>';
    const selected=square(s.dest),label=labels[s.piece],draft=!label?(selected?'Choose a piece for '+selected:'Choose a piece'):selected?label+' to '+selected:(s.dest.file||s.dest.rank)?label+' to '+partial(s.dest):label+' · choose a square';
    const origin=s.ask==='square'?square(s.origin)||partial(s.origin):s.ask?s.origin[s.ask]:'';
    const askLabel=s.ask==='square'?'Starting square':'Starting '+s.ask;
    const standardPieces='<div class="piece-keys" role="group" aria-label="Piece to move">'+kinds.map(([k,n])=>btn('piece',k,V.piece({type:k,color:'w'})+'<span>'+n+'</span>','piece-key',dis(locked)+' aria-pressed="'+(s.piece===k)+'"')).join('')+'</div>';
    const fields=(s.ask==='file'||s.ask==='square'||!s.ask&&!grid?pad(files,'file',s.ask?'Starting file':'Destination file',s,locked):'')+
       (s.ask==='rank'||s.ask==='square'||!s.ask&&!grid?pad(ranks,'rank',s.ask?'Starting rank':'Destination rank',s,locked):'');
    const prompt=s.ask?'<p class="move-prompt">'+(s.ask==='square'?'More than one starting square. Enter where your piece starts.':'More than one start. Choose the '+s.ask+' your piece starts on.')+'</p>':'';
    return '<section class="move-entry pad" aria-label="Enter a move"><div class="move-draft"><strong>'+V.esc(draft)+'</strong>'+(s.ask?'<span>'+askLabel+(origin?' '+origin:'')+'</span>':'')+'</div>'+
      (s.ask?'':standardPieces)+prompt+'<div class="move-pad">'+fields+'</div>'+
      '<div class="pad-actions move-actions">'+btn('back','','Undo','flat',dis(locked||!s.order.length&&!s.ask))+
       (s.ask?btn('edit','','Edit move','flat',dis(locked)):btn('clear','','Clear','flat',dis(locked||s.piece===s.defaultPiece&&!s.order.length)))+
       btn('submit','','Play move','primary',dis(locked||!ready(s)))+'</div>'+
      (notice?'<p class="pad-note" role="status">'+V.esc(notice)+'</p>':'')+'</section>';
  }
  return {make,input,square,ready,resolve,ask,render};
})();
if(typeof module==='object')module.exports=BIM_MOVE;
