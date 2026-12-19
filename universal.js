"use strict";
// La saisie filtre la bibliothèque sur place. L’envoi aux catalogues exige une action explicite.
function createUniversal({$,items,matches,matchKey,keyOf,labels,providers,access,load,local,row,arrow,preview,detail,add,settings,fold}){
  const input=$("findInput"),results=$("matches"),remote=$("universalResults");
  const cats=Object.keys(providers);
  let current=null,category="",returning=false,refreshResults=null;
  const cache=new Map();
  const el=(tag,cls,label)=>{const e=document.createElement(tag);e.className=cls;e.textContent=label||"";return e;};
  function button(cls,label,fn){
    const b=el("button",cls,label);b.type="button";b.onclick=fn;return b;
  }
  function stop(){
    refreshResults=null;
    if(current){current.abort();current=null;}
  }
  function reset(){
    stop();returning=false;category="";
    remote.replaceChildren();remote.hidden=true;
    const q=input.value.trim();
    $("universalGo").disabled=q.length<2;
    $("universalHelp").textContent=q.length===1?"Saisis au moins deux caractères pour chercher partout.":"La saisie reste locale. Entrée lance la recherche sur les services disponibles.";
    $("universalManual").textContent=q?"Ajouter « "+q.slice(0,40)+(q.length>40?"…":"")+" »":"Ajouter un titre";
    drawLibrary(q);
  }
  function drawLibrary(q){
    results.replaceChildren();
    const found=items().filter(it=>!q||matches(it,q)).sort((a,b)=>Date.parse(b.updatedAt||b.dateAdded)-Date.parse(a.updatedAt||a.dateAdded));
    const label=el("h3","",q?"Ma bibliothèque · "+found.length:"Ajouts récents");
    results.append(label);
    if(!found.length)results.append(el("p","uMuted",items().length?"Aucun titre correspondant.":"Ta bibliothèque est vide."));
    let offset=0;
    function page(){
      const count=offset?20:5;
      for(const it of found.slice(offset,offset+count)){
        results.append(row(it,arrow,()=>{returning=false;detail(it.id);}));
      }
      offset+=count;
      if(found.length>offset){
        const more=button("textAction","Voir plus dans ma bibliothèque",()=>{more.remove();page();});
        results.append(more);
      }
    }
    page();
  }
  function compactLibrary(){
    results.querySelectorAll(".result-row").forEach((b,i)=>b.hidden=i>=3);
    const more=results.querySelector(".textAction");
    if(more)more.hidden=true;
    if(results.querySelectorAll(".result-row").length>3){
      const expand=button("textAction","Afficher mes autres titres",()=>{
        results.querySelectorAll(".result-row").forEach(b=>b.hidden=false);
        expand.remove();if(more)more.hidden=false;
      });
      results.querySelector(".uExpand")?.remove();expand.classList.add("uExpand");results.append(expand);
    }
  }
  function show(){
    const q=input.value.trim();
    if(q.length<2)return;
    stop();
    const ctrl=current=new AbortController();
    const signal=ctrl.signal;

    let saved=items(),savedIds=new Set(saved.map(keyOf)),savedNames=new Set(saved.map(matchKey));
    const received=new Map();
    const hidden=new Set(),failed=new Set(),blocks=new Map(),tabs=new Map();
    const bar=el("div","uTabs"),status=el("p","uNotice"),wrap=el("div","uWrap"),foot=el("div","uFoot");
    status.setAttribute("role","status");bar.setAttribute("aria-label","Catégorie");bar.setAttribute("role","group");
    remote.hidden=false;remote.replaceChildren(bar,status,wrap,foot);
    compactLibrary();
    let todo=cats.length,total=0;
    const update=()=>{
      if(current!==ctrl)return;
      for(const [cat,tab] of tabs){
        tab.setAttribute("aria-pressed",cat===category);
        if(cat)blocks.get(cat).hidden=(!!category&&cat!==category)||(!category&&!blocks.get(cat).dataset.count);
      }
      const n=category?Number(blocks.get(category).dataset.count||0):total;
      const searching=category?blocks.get(category).dataset.loading==="1":todo>0;
      const details=[];
      if(searching)details.push("Recherche en cours…");
      else details.push(n?n+" suggestion"+(n===1?"":"s")+" hors bibliothèque":"Aucun autre titre");
      if(!navigator.onLine)details.push("Hors ligne · Sélection intégrée");
      else{
        const unavailable=[...failed].filter(cat=>!category||cat===category);
        const missing=[...hidden].filter(cat=>!category||cat===category);
        if(unavailable.length)details.push("Indisponible · "+[...new Set(unavailable.map(c=>providers[c][0]))].join(", "));
        if(missing.length)details.push("À configurer · "+[...new Set(missing.map(c=>providers[c][0]))].join(", "));
      }
      status.textContent=details.join("   ·   ");
      foot.replaceChildren();
      if(failed.size&&!todo)foot.append(button("textAction","Réessayer",show));
      if(hidden.size&&navigator.onLine)foot.append(button("textAction","Mes services",settings));
    };
    for(const cat of ["",...cats]){
      const tab=button("","",()=>{category=cat;update();});
      tab.textContent=cat?labels[cat]:"Tout";bar.append(tab);tabs.set(cat,tab);
      if(!cat)continue;
      const box=el("section","uGroup");box.dataset.loading="1";blocks.set(cat,box);wrap.append(box);
    }
    const query=fold(q);
    const base=local().filter(it=>matches(it,q));
    
    const render=(cat,list)=>{
      received.set(cat,list);
      const box=blocks.get(cat),keys=new Set(),names=new Set();
      box.replaceChildren();
      const rank=v=>fold(v.title)===query?2:fold(v.title).startsWith(query)?1:0;
      const options=[...list,...base.filter(it=>it.category===cat)].filter(it=>{
        if(!it?.title||it.category!==cat)return false;
        const id=keyOf(it),name=matchKey(it);
        if(savedIds.has(id)||savedNames.has(name)||keys.has(id)||names.has(name))return false;
        keys.add(id);names.add(name);return true;
      }).sort((a,b)=>rank(b)-rank(a));
      total+=options.length;
      box.dataset.count=options.length?String(options.length):"";
      box.dataset.loading="0";
      if(!options.length)return;
      box.append(el("h3","",labels[cat]+" · "+options.length));
      const draw=it=>box.append(row(it,arrow,()=>{returning=true;preview(it);}));
      options.slice(0,3).forEach(draw);
      if(options.length>3){
        const rest=button("textAction","Voir les "+options.length+" résultats",()=>{
          rest.remove();options.slice(3).forEach(draw);
        });
        box.append(rest);
      }
    };
    update();
    // Retour d’une fiche ajoutée depuis la loupe. Réutiliser les groupes sans relancer les API.
    refreshResults=()=>{
      if(saved===items())return;
      saved=items();savedIds=new Set(saved.map(keyOf));savedNames=new Set(saved.map(matchKey));
      drawLibrary(q);compactLibrary();total=0;
      for(const [cat,list] of received)render(cat,list);
      update();
    };
    const timer=setTimeout(()=>ctrl.abort("timeout"),11500);
    // Chaque groupe apparaît indépendamment des autres fournisseurs.
    for(const cat of cats)(async()=>{
      let list=[];
      const id=JSON.stringify([cat,q.toLocaleLowerCase("fr")]);
      try{
        const hit=cache.get(id);
        if(!access(cat))hidden.add(cat);
        else if(hit&&Date.now()-hit.time<300000)list=hit.rows;
        else if(navigator.onLine){
          list=await load(cat,q,signal);
          if(!Array.isArray(list))throw Error();
          if(!signal.aborted){
            if(cache.size>=42)cache.delete(cache.keys().next().value);
            cache.set(id,{time:Date.now(),rows:list});
          }
        }
      }catch{failed.add(cat);}
      finally{
        if(current!==ctrl)return;
        render(cat,list);todo--;if(!todo)clearTimeout(timer);
        update();
      }
    })();
  }
  function leave(id,next){
    if(id==="findOverlay"){
      if(next==="detailOverlay")return false;
      if(!returning||next!=="previewOverlay"){stop();returning=false;}
    }else if(id==="previewOverlay"||id==="detailOverlay"){
      const back=returning&&!next;
      if(back)refreshResults?.();else stop();
      returning=false;return back;
    }
    return false;
  }
  input.oninput=reset;
  input.onkeydown=e=>{
    if(e.key==="Enter"&&!e.isComposing){e.preventDefault();if(input.value.trim().length>=2)show();}
  };
  $("universalGo").onclick=show;
  $("universalManual").onclick=()=>add(category,input.value.trim());
  return {reset,leave,back:()=>{returning=true;}};
}
