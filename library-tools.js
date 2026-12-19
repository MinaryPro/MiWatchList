"use strict";
function createLibraryTools({$,items,fold,keyOf,render,review,progress}){
  // Une édition remplace uniquement l’objet modifié. Les autres index restent valables.
  const index=new WeakMap();
  function record(it){
    if(index.has(it))return index.get(it);
    const title=fold(it.title),genres=(it.genres||[]).map(fold);
    const fields=[title,...genres];
    for(const text of [it.artist||it.extra?.artist,it.author||it.extra?.author,it.album,it.year])if(text)fields.push(fold(text));
    const creator=it.artist||it.author||it.extra?.artist||it.extra?.author;
    const info={fields,genres,year:parseInt(it.year)||0,
      creator:creator?fold(creator):"",title,
      added:Date.parse(it.dateAdded)||0,modified:Date.parse(it.updatedAt||it.dateAdded)||0};
    index.set(it,info);
    return info;
  }
  let lastQ,query;
  function matches(it,q){
    if(q!==lastQ){lastQ=q;query=fold(q);}
    return query?record(it).fields.some(s=>s.includes(query)):String(it.title).includes(q);
  }
  function same(a,b){
    if(a.category!==b.category)return "";
    if(a.externalId!=null&&a.externalId!==""&&a.source&&a.source!=="manual"&&keyOf(a)===keyOf(b))return "Même identifiant";
    const l=record(a),r=record(b);
    if(!l.title||l.title!==r.title||(l.year&&r.year&&l.year!==r.year)||(l.creator&&r.creator&&l.creator!==r.creator))return "";
    return l.year&&r.year?"Même titre et année":"Même titre · année à vérifier";
  }
  let previous,duplicateIds,why;
  function duplicates(){
    if(previous===items())return duplicateIds;
    previous=items();duplicateIds=new Set();why=new Map();
    const known=new Map(),titles=new Map();
    function pair(a,b,reason){
      if(!reason)return;
      for(const row of [a,b]){
        duplicateIds.add(row.id);
        if(!why.has(row.id)||reason==="Même identifiant")why.set(row.id,reason);
      }
    }
    for(const it of previous){
      if(it.externalId!=null&&it.externalId!==""&&it.source&&it.source!=="manual"){
        const id=keyOf(it),other=known.get(id);
        if(other)pair(it,other,"Même identifiant");
        known.set(id,it);
      }
      const title=it.category+":"+record(it).title;
      const group=titles.get(title)||[];
      group.forEach(row=>pair(it,row,same(it,row)));
      group.push(it);titles.set(title,group);
    }
    return duplicateIds;
  }
  const filters=["genre31","source31","minYear31","maxYear31","score31","state31"];
  const active=()=>filters.filter(k=>$(k).value!=="").length;
  function clear(){
    for(const name of filters)$(name).value="";
    $("filterWarning").hidden=true;
  }
  function apply(){
    const count=active();
    $("filterTools").classList.toggle("using",count>0);
    $("filterLabel").textContent=count?"Filtres avancés · "+count:"Filtres avancés";
    $("reset31").hidden=!count;
    const min=Number($("minYear31").value),max=Number($("maxYear31").value),score=$("score31").value;
    const genre=$("genre31").value,source=$("source31").value,mode=$("state31").value;
    $("filterWarning").hidden=!(min&&max&&min>max);
    if(!count)return ()=>true;
    const twins=mode==="duplicate"?duplicates():null;
    return it=>{
      const row=record(it);
      if(genre&&!row.genres.includes(genre)||source&&source!==(it.source||"manual"))return false;
      if((min||max)&&(!row.year||row.year<min||max&&row.year>max))return false;
      if(score==="unrated"?it.userRating>0:score&&Number(it.userRating||0)<Number(score))return false;
      if(mode==="duplicate")return twins.has(it.id);
      if(mode==="noCover")return !it.poster;
      if(mode==="notes")return !!String(it.notes||"").trim();
      if(mode==="unlisted")return !it.lists?.length;
      if(mode==="started"){
        if(it.status==="termine")return false;
        const [seen,max]=it.category==="jeu"?[it.percentComplete,100]:it.category==="livre"?[it.currentPage,it.totalPages]:[it.episodesWatched,it.totalEpisodes];
        return seen>0&&(!max||seen<max);
      }
      return true;
    };
  }
  const sources={manual:"Saisie manuelle",tmdb:"TMDB",anilist:"AniList",rawg:"RAWG",openlibrary:"Open Library",googlebooks:"Google Books",youtube:"YouTube"};
  function choices(){
    const genres=new Map(),providers=new Map();
    for(const it of items()){
      for(const g of it.genres||[])if(fold(g))genres.set(fold(g),g);
      const p=it.source||"manual";
      providers.set(p,Object.hasOwn(sources,p)?sources[p]:String(p));
    }
    for(const [select,options] of [[$("genre31"),genres],[$("source31"),providers]]){
      const chosen=select.value;
      select.length=1;
      for(const [value,name] of [...options].sort((a,b)=>a[1].localeCompare(b[1],"fr")))select.add(new Option(name,value));
      if(chosen&&options.has(chosen))select.value=chosen;
    }
  }
  function init(){
    $("filterTools").onclick=()=>{
      const open=$("advanced31").hidden;
      if(open)choices();
      $("advanced31").hidden=!open;
      $("filterTools").setAttribute("aria-expanded",open);
      if(open)render();
    };
    $("review31").onclick=review;
    $("reset31").onclick=()=>{clear();render();};
    for(const name of filters)$(name).oninput=render;
  }
  return {init,apply,clear,active,record,matches,duplicates,same,reason:id=>why.get(id)};
}
