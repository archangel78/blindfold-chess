const BIM_PAD=(function(){
  const files='abcdefgh', ranks='12345678';
  const make=n=>({slots:Array.from({length:n},()=>({file:'',rank:''})),active:0,order:[]});
  const str=s=>s.file&&s.rank?s.file+s.rank:'';
  const cell=s=>s.file||s.rank?(s.file||'·')+(s.rank||'·'):'··';
  function enter(p,k){
    const slot=p.active, part=files.includes(k)?'file':ranks.includes(k)?'rank':null;
    if(!part||k.length!==1)return false;
    p.slots[slot][part]=k;p.order=p.order.filter(e=>e[0]!==slot||e[1]!==part);p.order.push([slot,part]);
    if(str(p.slots[slot])){const i=p.slots.findIndex(x=>!str(x));if(i>=0)p.active=i;}
    return true;
  }
  function back(p){const e=p.order.pop();if(e){p.slots[e[0]][e[1]]='';p.active=e[0];}}
  function render(p,{locked=false,notice='',promotion=false}={}){
    if(promotion)return '<div class="pad promote" aria-label="Promotion"><strong>Promote to:</strong><div class="action-row">'+[['q','Queen'],['r','Rook'],['b','Bishop'],['n','Knight']].map(([key,label])=>'<button type="button" class="'+(key==='q'?'primary':'outline')+'" data-promo="'+key+'">'+label+'</button>').join('')+'<button type="button" class="flat" data-pad="cancel">Cancel</button></div></div>';
    const s=p.slots.map(str),same=p.slots.length===2&&s[0]&&s[0]===s[1],ready=s.every(Boolean)&&!same,dis=locked?' disabled':'';
    const padRow=(chars,label)=>'<div class="pad-keys" role="group" aria-label="'+label+'">'+[...chars].map(k=>'<button type="button" class="pad-key" data-pad="'+k+'"'+dis+'>'+k+'</button>').join('')+'</div>';
    const strip=p.slots.map((v,i)=>'<button type="button" data-pad="slot'+i+'" class="pad-slot" aria-pressed="'+(i===p.active)+'"'+dis+'><span>'+(p.slots.length===1?'Square':i===0?'From':'To')+'</span><b>'+cell(v)+'</b></button>').join(p.slots.length===2?'<span class="pad-arrow" aria-hidden="true">›</span>':'');
    return '<div class="pad" aria-label="Coordinate pad"><div class="pad-strip">'+(locked?'<strong>Bot is thinking…</strong>':strip)+'</div>'+
    padRow(files,'Files a to h')+padRow(ranks,'Ranks 1 to 8')+
    (p.slots.length===1?'<div class="pad-actions single"><button type="button" class="flat" data-pad="back"'+dis+'>Undo</button><button type="button" class="flat" data-pad="clear"'+dis+'>Clear</button></div>':
      '<div class="pad-actions"><button type="button" data-pad="back"'+dis+'>Undo</button><button type="button" data-pad="clear"'+dis+'>Clear</button><button type="button" class="primary" data-pad="submit"'+(ready&&!locked?'':' disabled')+'>Play move'+'</button></div>')+
    (same?'<p class="pad-note">Pick two different squares.</p>':notice?'<p class="pad-note" role="status">'+notice+'</p>':'')+'</div>';
  }
  return {files,ranks,make,str,enter,back,render};
})();
if(typeof module==="object")module.exports=BIM_PAD;
