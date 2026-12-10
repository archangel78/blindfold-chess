const BIM_STORE=(function(){
  const keys={active:'bim.v5.active',games:'bim.v5.games',records:'bim.v5.records',settings:'bim.v5.settings',broken:'bim.v5.broken',v4:'board-in-mind-games-v4'};
  let enabled=true;
  function raw(k){try{return localStorage.getItem(keys[k]);}catch(_){enabled=false;return null;}}
  function read(k,def){try{return JSON.parse(raw(k))??def;}catch(_){return def;}}
  function write(k,v){try{localStorage.setItem(keys[k],JSON.stringify(v));}catch(_){enabled=false;}}
  function erase(k){try{localStorage.removeItem(keys[k]);}catch(_){enabled=false;}}
  function broken(){try{const prior=raw('active');if(prior)localStorage.setItem(keys.broken,prior);}catch(_){enabled=false;}erase('active');}
  function clear(){for(const k of ['active','games','records','settings','broken'])erase(k);}
  return {raw,read,write,erase,broken,clear,available:()=>enabled};
})();
