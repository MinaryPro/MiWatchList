"use strict";
// Les épisodes spéciaux restent distincts des compteurs officiels.
function mwEpisodeUpdate(it,data){
  const next={...it},watched=Number(it.episodesWatched)||0;
  const count=v=>Number.isSafeInteger(v)&&v>0&&v<1000000?v:0;
  if(it.category==="anime"){
    const total=count(data.episodes);
    if(total>=watched&&total>=Number(it.totalEpisodes||0)&&total)next.totalEpisodes=total;
    if(data.nextAiringEpisode?.episode>0)next.airedCount=data.nextAiringEpisode.episode-1;
    if(data.status==="RELEASING"||data.nextAiringEpisode)next.releaseState="ongoing";
    if(["FINISHED","CANCELLED"].includes(data.status)){next.releaseState="ended";delete next.airedCount;}
  }else if(it.category==="serie"){
    const seasons=new Map((it.seasonsData||[]).map(s=>[Number(s.season),{...s}]));
    const before=seasons.size;
    for(const s of Array.isArray(data.seasons)?data.seasons:[]){
      const n=count(s.season_number),total=count(s.episode_count);
      if(!n||!total)continue;
      const prev=seasons.get(n);
      if(prev)prev.total=Math.max(prev.total,prev.watched,total);
      else seasons.set(n,{season:n,name:String(s.name||"Saison "+n),total,watched:0});
    }
    const list=[...seasons.values()].sort((a,b)=>a.season-b.season);
    const sum=list.reduce((v,s)=>v+s.total,0);
    // Un ancien compteur global ne suffit pas à déduire quelles saisons ont été vues.
    if(list.length&&(before||!watched)&&sum>=Math.max(watched,it.totalEpisodes||0)){
      next.seasonsData=list;next.totalEpisodes=sum;next.totalSeasons=list.length;
    }else if(!before&&count(data.number_of_episodes)>Math.max(watched,it.totalEpisodes||0))next.totalEpisodes=data.number_of_episodes;
    if(["Returning Series","In Production","Planned"].includes(data.status)||data.next_episode_to_air)next.releaseState="ongoing";
    if(["Ended","Canceled"].includes(data.status)){next.releaseState="ended";delete next.airedCount;}
    const last=data.last_episode_to_air;
    if(next.releaseState==="ongoing"&&last&&count(last.episode_number)&&seasons.has(last.season_number)){
      next.airedCount=list.filter(s=>s.season<last.season_number).reduce((n,s)=>n+s.total,0)+last.episode_number;
    }
  }
  if(it.status==="a_jour"&&(next.airedCount>watched||next.releaseState==="ended"&&next.totalEpisodes>watched))next.status="en_cours";
  return next;
}
function mwTracking({$,items,vault,media,settings,write,finish,open,render,toast,report,date,progress,status,changed,editing}){
  async function apply(entries){
    if(!entries.length||editing())return 0;
    const source=items(),active=new Set(source),put=[];
    for(const [row,data] of entries){
      if(!active.has(row))continue;
      const next=mwEpisodeUpdate(row,data);
      if(["status","totalEpisodes","totalSeasons","releaseState","airedCount"].every(k=>row[k]===next[k])&&JSON.stringify(row.seasonsData)===JSON.stringify(next.seasonsData))continue;
      put.push(next);
    }
    if(!put.length)return 0;
    await write({put,reason:"Avant mise à jour des épisodes",guard:rows=>{
      if(editing()||rows!==source)throw Error("Fiches modifiées. Relance l’actualisation.");
    }});
    render();return put.length;
  }
  function block(label){
    const d=document.createElement("details");d.className="block35";
    const title=document.createElement("summary");title.textContent=label;d.append(title);
    $("identity").before(d);return d;
  }
  function attach(it){
    const watch=["anime","serie"].includes(it.category);
    if(watch){
      const extra=block("Épisodes spéciaux, OAV et films");
      extra.id="extras35";
      const entries=it.extras35||[];
      extra.innerHTML+='<p>Ce suivi reste séparé de ta progression principale.</p><div id="extraRows35"></div><div class="extraControls"><select id="extraKind" aria-label="Format"><option>Spécial</option><option>OAV</option><option>Film</option></select><input id="extraName" aria-label="Titre du complément" maxlength="160" placeholder="Titre ou numéro"><button class="btn" type="button" id="extraAdd">Ajouter</button></div>';
      function draw(){
        $("extraRows35").replaceChildren();
        extra.querySelector("summary").textContent="Spéciaux, OAV et films"+(entries.length?" · "+entries.filter(x=>x.done).length+"/"+entries.length:"");
        entries.forEach((v,i)=>{
          const row=document.createElement("div"),label=document.createElement("label"),c=document.createElement("input"),b=document.createElement("button");
          c.type="checkbox";c.checked=v.done;
          c.onchange=()=>{v.done=c.checked;it.extras35=entries;changed();draw();};
          label.append(c,v.kind+" · "+v.name);
          b.type="button";b.textContent="Retirer";b.className="textAction";
          b.onclick=()=>{if(confirm("Retirer « "+v.name+" » du suivi ?")){entries.splice(i,1);it.extras35=entries;changed();draw();}};
          row.append(label,b);$("extraRows35").append(row);
        });
      }
      $("extraAdd").onclick=()=>{
        const name=$("extraName").value.trim();
        if(!name)return $("extraName").focus();
        entries.push({name,kind:$("extraKind").value,done:false});it.extras35=entries;$("extraName").value="";draw();changed();
      };
      $("extraName").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();$("extraAdd").click();}};
      draw();
    }
    if(watch||it.category==="film")source(it);
    const history=block("Versions de cette fiche");
    history.id="versions35";
    history.ontoggle=async()=>{
      if(!history.open||history.childElementCount>1)return;
      const p=document.createElement("p");p.textContent="Lecture des sauvegardes locales…";history.append(p);
      let found=0;
      try{
        for(const entry of vault.history()){
          const copy=await vault.readSnapshot(entry.id);
          if(!history.isConnected)return;
          const matches=(copy?.items||[]).filter(x=>mwIdentity(x)===mwIdentity(it));
          if(matches.length!==1)continue;
          const prev=matches[0];
          const b=document.createElement("button");b.type="button";b.className="version35";
          b.textContent=[date(entry.time),status[prev.status],progress(prev),prev.userRating?prev.userRating+"/10":"",String(prev.notes||"").slice(0,85)].filter(Boolean).join(" · ");
          b.onclick=()=>{if(confirm("Restaurer uniquement cette fiche dans son état du "+date(entry.time)+" ? La version actuelle sera sauvegardée."))finish(async()=>{
            try{
              await write({put:[{...prev,id:it.id}],reason:"Avant restauration de la fiche"});
              render();open(it.id);toast("Fiche restaurée");
            }catch(e){report(e);}
          });};
          history.append(b);found++;
        }
        p.textContent=found?"Choisis une copie pour restaurer cette fiche.":"Aucune copie unique dans les sept dernières sauvegardes locales.";
      }catch{p.textContent="Impossible de lire les copies locales.";}
    };
  }
  function source(it){
    const anime=it.category==="anime",service=anime?"AniList":"TMDB",origin=anime?"anilist":"tmdb";
    const box=block("Actualiser la fiche · "+service);
    box.innerHTML+='<p>Vérifie ou corrige le numéro de la fiche sur '+service+'. Les épisodes déjà vus, tes notes et les images personnalisées sont conservés.</p><div class="extraControls"><input aria-label="Identifiant '+service+'" inputmode="numeric" id="external35" placeholder="Identifiant"><button class="btn" id="update35" type="button">Vérifier</button></div><p role="status" id="hint35"></p>';
    const input=$("external35"),b=$("update35"),out=$("hint35");
    if(it.source===origin)input.value=it.externalId||"";
    b.onclick=async()=>{
      const id=input.value.trim();
      if(!/^[1-9]\d{0,8}$/.test(id)){out.textContent="Saisis un identifiant numérique valide.";return;}
      if(!anime&&!settings.tmdbKey){out.textContent="Active TMDB dans les réglages.";return;}
      if(!navigator.onLine){out.textContent="Connexion nécessaire pour vérifier la fiche.";return;}
      if(items().some(x=>x.id!==it.id&&x.source===origin&&x.category===it.category&&String(x.externalId)===id)){
        out.textContent="Cette référence est déjà dans ta bibliothèque.";return;
      }
      b.disabled=input.disabled=true;out.textContent="Vérification en cours…";
      try{
        const opts={signal:AbortSignal.timeout(12000),cache:"no-store"};
        const res=anime?await media.request("https://graphql.anilist.co",{...opts,method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:"query Suivi($id:Int){Media(id:$id,type:ANIME){id title{romaji english} episodes status duration genres description(asHtml:false) startDate{year} coverImage{large} nextAiringEpisode{episode}}}",variables:{id:Number(id)}})}):
          await media.request("https://api.themoviedb.org/3/"+(it.category==="film"?"movie":"tv")+"/"+id+"?language=fr-FR&api_key="+encodeURIComponent(settings.tmdbKey),opts);
        if(!res.ok)throw Error();
        const json=await res.json(),d=anime?json.data?.Media:json;
        if(!box.isConnected||!editing()||!box.closest(".open"))return;
        const name=anime?(d?.title?.romaji||d?.title?.english):d?.title||d?.name;
        if(!name||Number(d?.id)!==Number(id))throw Error();
        const different=it.source!==origin||String(it.externalId)!==id;
        const year=anime?d.startDate?.year:String(d.release_date||d.first_air_date||"").slice(0,4);
        out.textContent=name+(year?" · "+year:"");
        if(!confirm(out.textContent+"\n"+(different?"Remplacer la référence et actualiser les informations ? Les saisons sont rapprochées par numéro.":"Mettre à jour le résumé, les genres, la date, la durée et les épisodes disponibles ?")+"\nTon titre et ta progression seront conservés."))return;
        finish(async()=>{
          try{
            const row=items().find(r=>r.id===it.id);
            if(!row)return;
            const next=mwEpisodeUpdate(row,d);
            if(different){next.linkOrigin=mwIdentity(row);next.source=origin;next.externalId=Number(id);}
            if(year)next.year=String(year);
            if(d.overview||d.description)next.overview=String(d.overview||d.description).replace(/<[^>]+>/g," ");
            if(d.genres?.length)next.genres=d.genres.map(g=>String(g.name||g));
            next.runtime=Number(d.duration||d.runtime||d.episode_run_time?.[0])||row.runtime||null;
            const poster=anime?d.coverImage?.large:(d.poster_path?"https://image.tmdb.org/t/p/w500"+d.poster_path:null);
            if(poster&&/^https:\/\//.test(poster)&&!Object.hasOwn(row,"originalPoster")&&!String(row.poster).startsWith("data:")&&(!row.poster||row.source===origin))next.poster=poster;
            if(d.vote_average)next.extRating=Number(d.vote_average);
            await write({put:[next],reason:"Avant actualisation de la fiche",guard:rows=>{if(!rows.includes(row))throw Error("Fiche modifiée entre-temps.");}});
            render();open(it.id);toast("Fiche actualisée");
          }catch(err){report(err);}
        });
      }catch{out.textContent="Fiche introuvable ou service indisponible. Aucune modification.";}
      finally{b.disabled=input.disabled=false;}
    };
  }
  return {apply,attach};
}
