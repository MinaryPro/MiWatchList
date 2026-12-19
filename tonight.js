"use strict";
// Suggestions calculées dans le navigateur. Les requêtes de durée et d’offre
// sont limitées aux titres à vérifier, après application des filtres locaux.
function createTonight({detailData,fetch,shared,$,fold,cover,esc,items,discover,keyOf,category,episodeLimit,apiKey,ownKey,open,openKeys,openDetail,preview}){
  const kinds=["film","serie","anime"];
  const services={
    netflix:["netflix","netflixstandardwithads","netflixstandardavecpub"],
    prime:["amazonprimevideo","primevideo","amazonprimevideowithads","primevideowithads"],
    canal:["canal","canalplus"],
    apple:["appletv","appletvplus"]
  };
  const labels={netflix:"Netflix",prime:"Prime Video",canal:"Canal+",apple:"Apple TV+"};
  const names={comedy:"comédie",adventure:"aventure",drama:"drame",action:"action",scifi:"science-fiction",fantasy:"fantastique",thriller:"thriller",horror:"horreur",mystery:"mystère",romance:"romance",animation:"animation"};
  const genre=g=>fold(names[fold(g)]||g);
  const titleKey=x=>fold(x.title)+"|"+(x.year||"");
  const tmdb=x=>x.source==="tmdb"&&["film","serie"].includes(x.category)&&/^\d+$/.test(x.externalId);
  const ani=x=>x.source==="anilist"&&x.category==="anime"&&/^\d+$/.test(x.externalId);
  const minutes=x=>Number.isInteger(Number(x))&&x>0&&x<=1440?Number(x):0;
  const storeKey=ownKey("tonight28");
  let cache={};
  try{const data=JSON.parse(localStorage.getItem(storeKey));if(data&&typeof data==="object"&&!Array.isArray(data))cache=data;}catch{}
  const cached=x=>{
    const row=cache[keyOf(x)];
    return row&&Date.now()-row.time<12*3600000?row:null;
  };
  function save(){
    const keep=Object.entries(cache).filter(([,v])=>v?.time>Date.now()-12*3600000).sort((a,b)=>b[1].time-a[1].time).slice(0,400);
    cache=Object.fromEntries(keep);
    try{localStorage.setItem(storeKey,JSON.stringify(cache));}catch{}
  }
  function lengthOf(x){return minutes(x.runtime)||minutes(cached(x)?.runtime);}
  const episodic=x=>x.category==="serie"||x.category==="anime"&&Number(x.totalEpisodes||x.extra?.totalEpisodes)!==1;
  function duration(x){
    const n=lengthOf(x);
    if(!n)return "Durée inconnue";
    const time=n<60?n+" min":Math.floor(n/60)+" h"+(n%60?" "+String(n%60).padStart(2,"0"):"");
    return time+(episodic(x)?" / ép.":"");
  }
  function season(x){
    const s=x.seasonsData?.find(s=>s.watched<s.total);
    if(s)return "S"+String(s.season).padStart(2,"0")+" E"+String(Number(s.watched||0)+1).padStart(2,"0");
    if(episodic(x)&&x.episodesWatched)return "Épisode "+(Number(x.episodesWatched)+1);
    return "";
  }
  function validLink(s){
    try{
      const url=new URL(s);
      if(url.protocol==="https:"&&["www.themoviedb.org","themoviedb.org"].includes(url.hostname))return url.href;
    }catch{}
    return "";
  }
  async function get(url,options={},signal){
    const ctrl=new AbortController();
    const abort=()=>ctrl.abort();
    if(signal?.aborted)throw Error("cancel");
    signal?.addEventListener("abort",abort,{once:true});
    const timer=setTimeout(abort,6500);
    try{
      const response=await fetch(url,{...options,signal:ctrl.signal,credentials:"omit",cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      return await response.json();
    }finally{
      clearTimeout(timer);
      signal?.removeEventListener("abort",abort);
    }
  }
  async function lookup(x,signal){
    if(cached(x))return cached(x);
    if(!tmdb(x)||!apiKey()||!navigator.onLine)throw Error("missing");
    const type=x.category==="film"?"movie":"tv";
    const url="https://api.themoviedb.org/3/"+type+"/"+x.externalId+"?api_key="+encodeURIComponent(apiKey())+"&language=fr-FR&append_to_response=watch%2Fproviders";
    const memo=detailData(x);
    const details=memo?.["watch/providers"]?memo:await get(url,{},signal);
    if(!details||Number(details.id)!==Number(x.externalId))throw Error("data");
    const french=details["watch/providers"]?.results?.FR;
    function providers(field){
      const arr=french?.[field];
      return Array.isArray(arr)?[...new Set(arr.map(p=>p?.provider_name).filter(p=>typeof p==="string"&&p.length<100))]:[];
    }
    const row={
      time:Date.now(),runtime:minutes(details.runtime)||minutes(details.episode_run_time?.[0]),
      subscription:providers("flatrate"),rent:providers("rent"),buy:providers("buy"),link:validLink(french?.link),
      release:type==="movie"?details.release_date:details.first_air_date
    };
    cache[keyOf(x)]=row;
    return row;
  }
  async function animeTimes(arr,signal){
    const ids=arr.map(x=>Number(x.externalId));
    const query="query Evening($ids:[Int]) { Page(perPage:25) { media(type:ANIME,id_in:$ids) { id duration } } }";
    const res=await get("https://graphql.anilist.co",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({query,variables:{ids}})},signal);
    if(!Array.isArray(res.data?.Page?.media))throw Error("data");
    for(const x of arr){
      const found=res.data.Page.media.find(r=>r.id===Number(x.externalId));
      if(found)cache[keyOf(x)]={time:Date.now(),runtime:minutes(found.duration)};
    }
  }
  function available(x,service){
    return tmdb(x)&&cached(x)?.subscription?.some(name=>services[service]?.includes(fold(name)));
  }
  function attach(panel,x){
    if(!tmdb(x))return;
    const block=document.createElement("div");
    block.className="watchFR";
    const b=document.createElement("button"),area=document.createElement("div");
    b.type="button";b.textContent="Où regarder en France ?";
    b.setAttribute("aria-expanded","false");
    area.hidden=true;area.setAttribute("role","status");
    block.append(b,area);
    const anchor=panel.querySelector(".nightDuration,.previewSource");
    if(anchor)anchor.before(block);else panel.append(block);
    b.onclick=async()=>{
      area.hidden=!area.hidden;
      b.setAttribute("aria-expanded",String(!area.hidden));
      if(area.hidden)return;
      if(!apiKey()&&!cached(x)){area.textContent=shared()?"Connecte-toi avec un compte vérifié dans Cloud.":"Ajoute ta clé TMDB dans Réglages → Clés API.";return;}
      if(!navigator.onLine&&!cached(x)){area.textContent="Connecte-toi à Internet pour vérifier les offres.";return;}
      area.textContent="Recherche des offres…";b.disabled=true;
      try{
        const offer=await lookup(x);save();
        area.replaceChildren();
        for(const [field,title] of [["subscription","Abonnement"],["rent","Location"],["buy","Achat"]]){
          if(!offer[field]?.length)continue;
          const line=document.createElement("p"),strong=document.createElement("b");
          strong.textContent=title;line.append(strong," · "+offer[field].join(", "));area.append(line);
        }
        if(!area.childElementCount)area.textContent="Aucune offre renseignée pour la France.";
        const credit=document.createElement("small");
        credit.textContent="JustWatch via TMDB · "+new Date(offer.time).toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
        area.append(credit);
        if(validLink(offer.link)){
          const more=document.createElement("a");
          more.href=validLink(offer.link);more.target="_blank";more.rel="noopener noreferrer";more.textContent="Consulter les offres ↗";area.append(more);
        }
      }catch(err){
        area.textContent=err.message==="401"?"Vérifie ta clé TMDB dans Réglages.":"Impossible de vérifier les offres pour le moment.";
      }finally{b.disabled=false;}
    };
  }
  let controller=null,timer,shown=[],sourcePool=[],nextIndex=0,filter={},hasMore=false,wasDraw=false;
  function cancel(){
    clearTimeout(timer);
    controller?.abort();controller=null;
  }
  function preferences(){
    return {scope:$("nightScope").value,kind:$("nightKind").value,time:Number($("nightTime").value),service:$("nightService").value};
  }
  function ranked(){
    const library=items().filter(x=>kinds.includes(x.category));
    const known=new Set(library.map(keyOf)),titles=new Set(library.map(titleKey)),seen=new Set(),weights=new Map();
    const getGenres=x=>Array.isArray(x.genres)?x.genres.filter(g=>typeof g==="string").slice(0,12):[];
    for(const x of library){
      const points=(x.favorite?5:0)+(x.userRating>=8?3:x.userRating>0&&x.userRating<=4?-3:0)+(x.status==="termine"?1:x.status==="abandonne"?-2:0);
      if(points)for(const g of getGenres(x))weights.set(genre(g),(weights.get(genre(g))||0)+points);
    }
    const rows=[];
    for(const x of [...library,...discover()]){
      const mine=x.id!=null;
      if(filter.kind&&x.category!==filter.kind)continue;
      if(mine){
        if(filter.scope==="fresh"||["termine","abandonne","a_jour"].includes(x.status))continue;
        if(filter.scope==="resume"&&x.status!=="en_cours"&&x.status!=="pause")continue;
        const max=episodeLimit(x);
        if(episodic(x)&&max>0&&x.episodesWatched>=max)continue;
      }else if(filter.scope==="mine"||filter.scope==="resume"||known.has(keyOf(x))||titles.has(titleKey(x)))continue;
      if(seen.has(titleKey(x))||Number(x.year)>new Date().getFullYear())continue;
      if(filter.service&&!tmdb(x))continue;
      if(filter.time&&lengthOf(x)>filter.time)continue;
      seen.add(titleKey(x));
      const genres=getGenres(x).sort((a,b)=>(weights.get(genre(b))||0)-(weights.get(genre(a))||0));
      const match=genres.find(g=>weights.get(genre(g))>0);
      const points=genres.reduce((v,g)=>v+Math.max(-5,Math.min(5,weights.get(genre(g))||0)),0)/Math.max(1,genres.length);
      const resume=mine&&["en_cours","pause"].includes(x.status);
      const reason=resume?["À reprendre",season(x)].filter(Boolean).join(" · "):x.favorite?"Dans tes favoris":match?"Selon tes goûts · "+match:mine?"Dans ta liste à voir":"À découvrir";
      const score=(mine?2:0)+(resume?3:0)+(x.favorite?4:0)+points+((Number(x.extRating||x.rating)||0)/10);
      rows.push({x,score,reason,mine});
    }
    rows.sort((a,b)=>b.score-a.score);
    // Mélanger les formats sans dissimuler les autres résultats disponibles.
    const groups=kinds.map(k=>rows.filter(r=>r.x.category===k)).filter(g=>g.length).sort((a,b)=>b[0].score-a[0].score);
    const ordered=[];
    for(let i=0;i<rows.length;i++)for(const g of groups)if(g[i])ordered.push(g[i]);
    if(filter.scope==="all"&&ordered.length>=3&&!ordered.slice(0,3).some(r=>!r.mine)){
      const fresh=ordered.findIndex(r=>!r.mine);
      if(fresh>=3)ordered.splice(2,0,...ordered.splice(fresh,1));
    }
    return ordered;
  }
  function fits(x){
    const release=cached(x)?.release;
    if(release&&new Date(release+"T00:00:00")>new Date())return false;
    return (!filter.time||lengthOf(x)>0&&lengthOf(x)<=filter.time)&&(!filter.service||available(x,filter.service));
  }
  function render(rows){
    const root=$("nightRows");root.replaceChildren();
    for(const {x,reason,mine} of rows){
      const row=document.createElement("button");
      row.className="nightPick";row.type="button";
      const src=cover(x);
      const info=[category[x.category],x.year,duration(x)].filter(Boolean).join(" · ");
      const art=src?'<img alt="" src="'+esc(src)+'" onerror="this.remove()">':"";
      const service=filter.service?" · "+labels[filter.service]:"";
      row.innerHTML='<span class="nightPoster">'+art+'</span><span class="nightText"><strong>'+esc(x.title)+'</strong><span>'+esc(info)+'</span><small>'+esc(reason+service)+'</small></span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
      row.onclick=()=>{
        if(mine){
          const current=items().find(it=>it.id===x.id&&keyOf(it)===keyOf(x));
          if(!current){start();return;}
          openDetail(current.id);
        }else preview({...x,runtime:lengthOf(x)||x.runtime});
      };
      root.append(row);
    }
    $("nightEmpty").hidden=!!rows.length;
    $("nightDraw").hidden=rows.length<2&&!wasDraw;
    $("nightDraw").textContent=wasDraw?"Revoir les idées":"Choisis pour moi";
    $("nightNext").hidden=!hasMore&&!nextIndex;
    $("nightNext").textContent=hasMore?"Autres idées":"Recommencer";
    $("nightCredit").hidden=!filter.service;
  }
  function start(){
    cancel();filter=preferences();sourcePool=ranked();nextIndex=0;
    run();
  }
  async function run(){
    cancel();controller=new AbortController();
    const signal=controller.signal;
    const result=[];
    let failed=false,animeFailed=false,badKey=false,examined=0;
    const service=filter.service,needsKey=service&&!apiKey();
    $("nightKeys").hidden=true;$("nightEmpty").hidden=true;
    $("nightRows").replaceChildren();
    $("nightSummary").textContent="Sélection en cours…";
    $("nightNext").hidden=$("nightDraw").hidden=$("nightCredit").hidden=true;
    const knownFit=row=>fits(row.x);
    // Ne jamais lancer une requête par titre de la bibliothèque.
    if(filter.time&&!service&&navigator.onLine&&sourcePool.slice(nextIndex).filter(knownFit).length<3){
      const missing=sourcePool.slice(nextIndex).map(r=>r.x).filter(x=>ani(x)&&!lengthOf(x)&&!cached(x)).slice(0,25);
      if(missing.length)try{await animeTimes(missing,signal);}catch{animeFailed=true;}
    }
    if(signal.aborted)return;
    const canCheck=x=>!failed&&tmdb(x)&&apiKey()&&navigator.onLine&&!cached(x)&&(service||filter.time&&!lengthOf(x));
    while(nextIndex<sourcePool.length&&result.length<3&&!signal.aborted){
      const batch=[];
      while(nextIndex<sourcePool.length&&batch.length<3-result.length){
        const row=sourcePool[nextIndex];
        if(canCheck(row.x)){
          if(examined>=12)break;
          examined++;batch.push(row);
        }else if(fits(row.x))batch.push(row);
        nextIndex++;
      }
      if(!batch.length)break;
      if(batch.some(row=>canCheck(row.x))){
        $("nightSummary").textContent=service?"Vérification des abonnements en France…":"Vérification des durées…";
        await Promise.all(batch.map(async({x})=>{
          if(!canCheck(x))return;
          try{await lookup(x,signal);}
          catch(e){if(e.message==="401")badKey=true;if(e.message!=="404")failed=true;}
        }));
      }
      if(signal.aborted)return;
      result.push(...batch.filter(knownFit));
      if(examined>=12)break;
    }
    if(signal.aborted)return;
    if(examined||filter.time)save();
    hasMore=sourcePool.slice(nextIndex).some(r=>fits(r.x)||canCheck(r.x));
    shown=result;wasDraw=false;render(result);
    const count=result.length;
    $("nightSummary").textContent=count?(count===1?"1 suggestion":count+" suggestions")+(filter.time?" · Durées connues":""):"Aucun résultat";
    if(!count){
      $("nightKeys").hidden=!(needsKey||badKey);
      $("nightHint").textContent=needsKey||badKey?(shared()?"Connecte-toi avec un compte vérifié pour filtrer par abonnement.":"Le filtre par abonnement nécessite une clé TMDB valide. Tu peux aussi choisir « Sans filtre »."):failed||animeFailed?"Certaines données sont indisponibles. Vérifie ta connexion et réessaie.":hasMore?"Aucune correspondance dans cette sélection. Essaie les titres suivants.":service?"Aucun abonnement confirmé pour ces titres. Seuls les films et séries liés à TMDB sont vérifiables.":filter.time?"Les durées inconnues sont exclues. Essaie une durée plus longue ou renseigne les minutes dans la fiche.":"Essaie une autre source ou un autre format.";
      if(!hasMore)$("nightNext").hidden=true;
    }
  }
  function init(){
    const launch=()=>{open();start();};
    $("tonightBtn").onclick=launch;
    $("nightLibrary").onclick=()=>{$("nightScope").value="mine";launch();};
    $("nightFields").onchange=()=>{
      cancel();
      $("nightSummary").textContent="Sélection en cours…";
      $("nightEmpty").hidden=$("nightCredit").hidden=true;
      $("nightRows").replaceChildren();
      $("nightNext").hidden=$("nightDraw").hidden=true;
      timer=setTimeout(start,140);
    };
    $("nightReset").onclick=()=>{
      for(const select of $("nightFields").querySelectorAll("select"))select.selectedIndex=0;
      start();
    };
    $("nightKeys").onclick=openKeys;
    $("nightNext").onclick=()=>hasMore?run():start();
    $("nightDraw").onclick=()=>{
      wasDraw=!wasDraw;
      render(wasDraw?[shown[Math.floor(Math.random()*shown.length)]]:shown);
      $("nightSummary").textContent=wasDraw?"Le choix du soir":shown.length+" suggestions";
    };
  }
  return {init,cancel,attach};
}
