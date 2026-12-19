"use strict";
// Les préférences sont calculées dans l’onglet. Seuls les identifiants des titres sources
// sont utilisés par les requêtes de similarité, comme lors de l’ouverture d’une fiche.
function createTaste({items,keyOf,fold,similar,allowed,visible,active,redraw}){
  const translations={drama:"drame",comedy:"comedie",scifi:"sciencefiction",fantasy:"fantastique",adventure:"aventure",mystery:"mystere",horror:"horreur",crime:"policier"};
  const genre=s=>translations[fold(s)]||fold(s);
  const related=new Map();
  let model,previous,loading=false,generation=0,batch=0,probed="";
  function learn(){
    if(previous===items())return model;
    previous=items();
    const weights=new Map(),types=new Map(),library=new Set(),titles=new Set(),sources=[];
    for(const it of previous){
      library.add(keyOf(it));titles.add(it.category+":"+fold(it.title)+"|"+(it.year||""));
      if(!visible(it.category))continue;
      const note=Number(it.userRating)||0;
      const score=(it.favorite?6:0)+(note?(note-5.8)*1.3:0)+({termine:1.6,en_cours:1.4,abandonne:-4,pause:.2}[it.status]||0);
      if(!score)continue;
      types.set(it.category,(types.get(it.category)||0)+score);
      if(score>=1&&/^\d+$/.test(it.externalId)&&allowed(it))sources.push({it,score});
      for(const g of new Set((it.genres||[]).map(genre))){
        const row=weights.get(g)||{value:0,best:0,title:""};
        row.value+=score;
        if(score>row.best){row.title=it.title;row.best=score;}
        weights.set(g,row);
      }
    }
    sources.sort((a,b)=>b.score-a.score||Date.parse(b.it.updatedAt||b.it.dateAdded)-Date.parse(a.it.updatedAt||a.it.dateAdded));
    model={weights,types,library,titles,sources};return model;
  }
  function seeds(){
    const choices=learn().sources.filter(e=>allowed(e.it)).slice(0,12);
    if(!choices.length)return [];
    const a=choices[batch%choices.length].it;
    const tail=choices.slice(batch%choices.length+1).concat(choices.slice(0,batch%choices.length));
    const b=tail.find(e=>e.it.category!==a.category)||tail[0];
    return b?[a,b.it]:[a];
  }
  function menu(base){
    const {weights,types,library,titles}=learn();
    const pool=new Map(),names=new Set();
    function include(r,anchor){
      if(!r?.title||!visible(r.category))return;
      const title=r.category+":"+fold(r.title)+"|"+(r.year||""),id=keyOf(r);
      if(library.has(id)||titles.has(title))return;
      if(pool.has(id)){if(anchor)pool.get(id).anchor=anchor;return;}
      if(names.has(title)||!r.poster&&!r.key)return;
      names.add(title);pool.set(id,{r,anchor});
    }
    base.forEach(x=>include(x));
    for(const it of seeds()){
      const list=related.get(keyOf(it))?.rows||[];
      for(const r of list)include(r,it);
    }
    const scored=[];
    let n=0;
    for(const {r,anchor} of pool.values()){
      const relatedGenres=(r.genres||[]).map(g=>weights.get(genre(g))).filter(Boolean).sort((a,b)=>b.value-a.value);
      const best=relatedGenres[0];
      const category=types.get(r.category)||0;
      let reason="";
      if(anchor)reason="Dans la lignée de "+anchor.title;
      else if(best?.value>0&&best.title)reason="Genre partagé avec "+best.title;
      else if(category>0)reason="D’après tes habitudes";
      const score=(anchor?7:0)+Math.max(-2,Math.min(2,category/8))+
        relatedGenres.reduce((s,g)=>s+Math.sign(g.value)*Math.log1p(Math.abs(g.value)),0)/Math.sqrt(relatedGenres.length||1)+(Number(r.rating)||0)/20;
      scored.push({...r,key:"taste-"+n++,live:r.live||!r.key,localKey:r.key,reason:reason||"À explorer",score});
    }
    scored.sort((a,b)=>b.score-a.score);
    // Éviter qu’un seul format occupe toute la première rangée.
    const result=[];
    while(scored.length&&result.length<24){
      const prev=result.slice(-2);
      const alt=prev.length===2&&prev[0].category===prev[1].category?scored.findIndex(r=>r.category!==prev[0].category&&r.score>0):-1;
      result.push(scored.splice(alt<0?0:alt,1)[0]);
    }
    if(batch&&result.length>3)result.push(...result.splice(0,batch*3%result.length));
    const explained=result.some(r=>r.reason!=="À explorer");
    const note=!result.length?"Tu connais déjà cette sélection. Actualise les tendances pour découvrir d’autres titres.":
      !explained?"Ajoute des favoris ou des notes pour affiner cette sélection.":"Selon tes favoris, tes notes et ta progression";
    return {result,note:loading?"Recherche de titres similaires…":note};
  }
  async function enrich(){
    if(!active()||!navigator.onLine)return;
    const selected=seeds();
    const id=JSON.stringify(selected.map(keyOf));
    if(!selected.length||id===probed)return;
    probed=id;
    const token=++generation;
    const jobs=selected.filter(it=>Date.now()-(related.get(keyOf(it))?.time||0)>3600000);
    loading=jobs.length>0;
    if(!loading)return;
    redraw();
    await Promise.allSettled(jobs.map(async it=>{
      const rows=await similar(it);
      if(!rows.length)return;
      if(related.size>24)related.delete(related.keys().next().value);
      related.set(keyOf(it),{time:Date.now(),rows});
    }));
    if(generation!==token)return;
    loading=false;
    if(active())redraw();
  }
  function shuffle(){batch++;probed="";redraw();enrich();}
  function reset(){
    previous=null;probed="";loading=false;generation++;batch=0;
  }
  return {menu,enrich,shuffle,reset};
}
