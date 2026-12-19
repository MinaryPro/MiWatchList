"use strict";
// Une même rangée pour la bibliothèque et l’accueil. Les dates proviennent du calendrier local.
function createFollow({$,rows,visible,showHome,hidden,agenda,rank,progress,pct,cover,esc,labels,open,advance,seeAll,icons}){
  const area=$("resumeSection"),track=$("resumeRow"),modes=[...area.querySelectorAll("[data-follow]")];
  const prev=$("followPrev"),next=$("followNext"),more=$("followMore");
  let mode="en_cours",data,previous=[],keep="";
  prev.innerHTML=icons.left;next.innerHTML=icons.right;
  function arrows(){
    prev.disabled=track.scrollLeft<2;
    next.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
  }
  prev.onclick=()=>track.scrollBy({left:-Math.max(260,track.clientWidth*.85)});
  next.onclick=()=>track.scrollBy({left:Math.max(260,track.clientWidth*.85)});
  track.onscroll=arrows;
  if(window.ResizeObserver)new ResizeObserver(arrows).observe(track);
  function hint(r){
    if(["serie","anime"].includes(r.category)){
      if(r.status==="a_jour")return progress(r)||"En attente de la suite";
      const season=r.seasonsData?.find(s=>s.watched<s.total);
      if(season)return "Saison "+season.season+" · Ép. "+(Number(season.watched||0)+1);
      const n=Number(r.episodesWatched)||0;
      if(r.totalEpisodes&&n>=r.totalEpisodes)return "Tous les épisodes vus";
      return "Épisode "+(n+1);
    }
    return progress(r)||r.artist||r.author||labels[r.category];
  }
  function card(it,entry){
    const c=document.createElement("article");
    c.className="resume-card";
    const sub=entry?entry.label:hint(it),line=entry?entry.when:labels[it.category];
    const b=document.createElement("button");b.className="followOpen";
    const val=Math.max(0,Math.min(100,pct(it)));
    b.innerHTML=(it.poster?'<img class="resume-poster" data-fallback-class="resume-poster" alt="" loading="lazy" decoding="async" src="'+esc(cover(it))+'" onerror="window.__imgFallback(this)">':'<span class="resume-poster">'+(icons[it.category]||"")+'</span>')+
      '<span class="resume-body"><span class="followType">'+esc(line)+'</span><span class="resume-title">'+esc(it.title)+'</span><span class="resume-sub">'+esc(sub)+'</span>'+
      (!entry&&val?'<span class="progress-bar"><span style="width:'+val+'%"></span></span>':'')+'</span>';
    b.onclick=()=>open(it.id);c.append(b);
    if(!entry&&it.status!=="a_jour")advance(c,it);
    if(entry){
      const date=document.createElement("button");date.className="dateJump";date.innerHTML=icons.right;
      date.setAttribute("aria-label","Voir dans le calendrier · "+it.title+" · "+entry.when);
      date.onclick=()=>agenda.openDay(entry.date);c.append(date);
    }
    return c;
  }
  function render(){
    if(hidden()){area.style.display="none";return;}
    const source=rows();
    const flags=Object.keys(labels).filter(visible).join();
    if(data!==source||keep!==flags){
      data=source;keep=flags;
      previous=source.filter(x=>(x.status==="en_cours"||x.status==="a_jour"||x.calendarDates?.length)&&visible(x.category));
    }
    const active=previous.filter(x=>x.status==="en_cours"),waiting=previous.filter(x=>x.status==="a_jour");
    const tracking=active.length||waiting.length;
    const week=(mode==="week"||!tracking)&&(previous.length||agenda.hasDates())?agenda.week().filter(e=>visible(e.it.category)):[];
    const present=tracking||week.length;
    $("homeResume").hidden=!present||!showHome();
    area.style.display=present?"block":"none";
    if(!present)return;
    if(mode!=="week"&&!(mode==="en_cours"?active:waiting).length)mode=active.length?"en_cours":waiting.length?"a_jour":"week";
    const list=mode==="week"?week:(mode==="en_cours"?active:waiting).sort((a,b)=>rank(b)-rank(a));
    for(const button of modes){
      const k=button.dataset.follow;
      button.setAttribute("aria-pressed",k===mode);
      button.hidden=k!=="week"&&!(k==="en_cours"?active:waiting).length;
    }
    const cap=mode==="week"?30:12;
    more.hidden=!list.length;more.textContent=mode==="week"?"Calendrier":"Tout voir ("+list.length+")";
    const saved=track.scrollLeft;
    const old=new Map([...track.children].map(c=>[c._key,c]));
    const needed=new Set();
    let cursor=track.firstElementChild;
    for(const r of list.slice(0,cap)){
      const e=mode==="week"?r:null,it=e?e.it:r;
      const key=JSON.stringify([mode,it.id,e?.uid,e?.date,e?.when,e?.label]);
      if(needed.has(key))continue;
      needed.add(key);
      let c=old.get(key);
      if(!c||c._row!==it){
        const fresh=card(it,e);fresh._key=key;fresh._row=it;
        if(c){if(cursor===c)cursor=fresh;c.replaceWith(fresh);}
        c=fresh;
      }
      if(c!==cursor)track.insertBefore(c,cursor);
      cursor=c.nextElementSibling;
    }
    for(const [key,c] of old)if(!needed.has(key))c.remove();
    $("followEmpty").hidden=!!list.length;
    track.hidden=!list.length;
    $("followSteps").hidden=list.length<2;
    if(saved)track.scrollTo({left:saved,behavior:"instant"});
    requestAnimationFrame(arrows);
  }
  more.onclick=()=>seeAll(mode);
  $("followPlan").onclick=()=>seeAll("week");
  modes.forEach(b=>b.onclick=()=>{mode=b.dataset.follow;track.scrollTo({left:0,behavior:"instant"});render();});
  return {render};
}
