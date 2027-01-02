"use strict";
function createAgenda({$,ownKey,settings,media,all,mark,go,showPopup,hidePopup,write,renderLibrary,openAdd,openDetail,toast,esc,cover,matches,icons,CAT_LABELS,ALL_CATEGORIES,itemMergeKey,failureMessage,rowsNow,view,popup,selecting,busyImport,tracking}){
    const pad=n=>String(n).padStart(2,"0");
    const day=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
    const today=()=>day(new Date());
    const at=s=>new Date(s+"T12:00:00");
    const valid=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&day(at(s))===s;
    const shift=(s,n)=>{const d=at(s);d.setDate(d.getDate()+n);return day(d);};
    const diff=(a,b)=>Math.round((at(a)-at(b))/86400000);
    const fmt=(s,opts)=>at(s).toLocaleDateString("fr-FR",opts);
    const cap=s=>s[0].toUpperCase()+s.slice(1);
    const friendly=s=>cap(fmt(s,{weekday:"long",day:"numeric",month:"long"}));
    const key=ownKey("release26"), prefsKey=ownKey("alerts26"),seenKey=ownKey("seen26");
    function load(k){try{return JSON.parse(localStorage.getItem(k))||{};}catch{return {};}}
    function store(k,value){try{localStorage.setItem(k,JSON.stringify(value));return true;}catch{return false;}}
    let upcoming=false;
    const changes=[];
    const defaults={track:false,returns:false,auto:false,notify:"off",time:"09:00",lead:0,favorites:false};
    let prefs={...defaults,...load(prefsKey)},cache=load(key),focus=today(),selected="",range="month",busy=false;
    let lastDay=today(),lastMessage="",editing=null,activeRows=[],opened=false;
    const manual=it=>Array.isArray(it.calendarDates)?it.calendarDates.filter(d=>d&&valid(d.date)&&typeof d.label==="string"&&typeof d.uid==="string"):[];
    const sourceKey=it=>it.category+":"+it.source+":"+it.externalId;
    const eligible=it=>it.status!=="abandonne"&&(it.status!=="termine"||prefs.returns&&it.category==="serie")&&/^\d+$/.test(it.externalId)&&
      ((it.category==="anime"&&it.source==="anilist")||(["serie","film"].includes(it.category)&&it.source==="tmdb"));
    function events(list=rowsNow()){
      const rows=[];
      for(const it of list){
        for(const e of manual(it))rows.push({...e,it,manual:true,at:0,source:"Manuel"});
        if(!eligible(it))continue;
        const entry=cache[sourceKey(it)];
        if(!Array.isArray(entry?.dates))continue;
        for(const d of entry.dates){
          const date=d.at?day(new Date(d.at)):d.date;
          if(it.status==="termine"&&!d.premiere)continue;
          if(valid(date))rows.push({...d,date,it,manual:false,episode:d.episode||/^(ep\d+|s\d+e\d+)$/.test(d.uid),source:it.source==="tmdb"?"TMDB":"AniList"});
        }
      }
      return rows.sort((a,b)=>a.date.localeCompare(b.date)||(a.at||0)-(b.at||0)||a.it.title.localeCompare(b.it.title,"fr"));
    }
    function countdown(e){
      if(e.at&&e.date===today()){
        const mins=Math.ceil((e.at-Date.now())/60000);
        if(mins<=0)return "Diffusé";
        return mins<60?"Dans "+mins+" min":"Dans "+Math.floor(mins/60)+" h "+pad(mins%60);
      }
      const n=diff(e.date,today());
      return n===0?"Aujourd’hui":n===1?"Demain":n===-1?"Hier":n>0?"Dans "+n+" jours":"Il y a "+(-n)+" jours";
    }
    const hour=e=>e.at?new Date(e.at).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):"";
    function next(it){
      const e=events([it]).find(e=>e.date>=today()&&(!e.at||e.at>Date.now()));
      return e?[e.label,friendly(e.date),hour(e),countdown(e)].filter(Boolean).join(" · "):"";
    }
    function bounds(){
      if(range==="week"){
        const start=shift(focus,-((at(focus).getDay()+6)%7));
        return [start,shift(start,6)];
      }
      const d=at(focus);d.setMonth(d.getMonth()+1,0);
      return [focus.slice(0,7)+"-01",day(d)];
    }
    function jump(date,pick=false){
      upcoming=false;focus=date;selected=pick?date:"";show();
    }
    function move(delta){
      if(range==="week")return jump(shift(focus,7*delta));
      const d=at(focus);d.setMonth(d.getMonth()+delta,1);jump(day(d));
    }
    function show(){
      const filter=$("calFilter").value;
      const allRows=events().filter(e=>!filter||(filter==="fav"?e.it.favorite:filter==="premiere"?e.premiere:filter==="episode"?e.episode:e.it.category===filter));
      const horizon=shift(today(),89);
      const soon=allRows.filter(e=>e.date>=today()&&e.date<=horizon&&(!e.at||e.at>Date.now()));
      const starts=soon.filter(e=>e.premiere).length;
      $("calUpcoming").setAttribute("aria-pressed",upcoming);
      $("calUpcoming").textContent=upcoming?"Revenir au calendrier":"À venir sur 90 jours";
      $("calSeasonCount").textContent=starts?starts+(starts===1?" début de saison":" débuts de saison"):"";
      const [from,to]=bounds();
      const week=range==="week",start=week?from:shift(from,-((at(from).getDay()+6)%7));
      const n=week?7:Math.ceil((diff(to,start)+1)/7)*7;
      const dates=new Map();
      for(const e of allRows)dates.set(e.date,(dates.get(e.date)||0)+1);
      const short=s=>fmt(s,{day:"numeric",month:"short"});
      $("calMonth").textContent=week?short(from)+" – "+short(to)+" "+to.slice(0,4):cap(fmt(from,{year:"numeric",month:"long"}));
      mark("#calRange button",b=>b.dataset.range===range);
      const focused=document.activeElement?.dataset.day;
      const grid=$("calDays");grid.replaceChildren();
      for(let i=0;i<n;i++){
        const d=shift(start,i),b=document.createElement("button"),count=dates.get(d)||0;
        b.dataset.day=d;b.textContent=String(at(d).getDate());
        b.classList.toggle("calOutside",d<from||d>to);
        b.setAttribute("aria-label",friendly(d)+" · "+count+" sortie"+(count>1?"s":""));
        b.setAttribute("aria-pressed",selected===d?"true":"false");
        if(d===today())b.setAttribute("aria-current","date");
        if(count)b.classList.add("hasEvent");
        b.onclick=()=>jump(d,selected!==d);
        grid.append(b);
        if(focused===d)b.focus({preventScroll:true});
      }
      const first=allRows.find(e=>e.date>=today()&&(!e.at||e.at>Date.now()));
      $("calJump").hidden=!first;
      if(first){
        $("calJump").textContent="Prochaine sortie · "+short(first.date)+" →";
        $("calJump").onclick=()=>jump(first.date,true);
      }
      const period=allRows.filter(e=>e.date>=from&&e.date<=to);
      activeRows=upcoming?soon:selected?period.filter(e=>e.date===selected):period;
      $("calHeading").textContent=upcoming?"Les 90 prochains jours":selected?friendly(selected):week?"Sorties de la semaine":"Sorties du mois";
      const pane=$("calEvents");pane.replaceChildren();
      const action=(text,handler)=>{
        const btn=document.createElement("button");btn.className="calLink";btn.textContent=text;btn.onclick=handler;pane.append(btn);
      };
      if(selected&&!upcoming)action(week?"Toute la semaine":"Tout le mois",()=>jump(focus));
      if(!activeRows.length){
        const empty=document.createElement("div");empty.className="calEmpty";
        const message=filter==="premiere"?"Les débuts de saison datés par TMDB apparaîtront ici. Active le suivi des séries terminées dans Sources et rappels.":!rowsNow().length?"Ajoute un premier titre à ta bibliothèque pour suivre ses sorties.":filter?"Essaie une autre catégorie ou une autre période.":selected?"Sélectionne un autre jour ou ajoute une date à un titre.":"Actualise les sorties ou ajoute une date à un titre de ta bibliothèque.";
        empty.innerHTML='<span class="calStamp">'+at(selected||focus).getDate()+'</span><h3>Aucune sortie '+(selected?"ce jour-là":"sur cette période")+'</h3><p>'+message+'</p>';
        pane.append(empty);
        if(!rowsNow().length)action("Ajouter un titre",()=>openAdd());
        else if(!filter&&!selected&&!busy&&navigator.onLine&&rowsNow().some(eligible)&&!lastMessage)
          action("Actualiser les sorties",()=>refresh(true));
        else if(filter)action("Tous les titres",()=>{$("calFilter").value="";show();});
        else action("Ajouter une date",()=>add());
      }
      let last="";
      for(const e of activeRows){
        if(!selected&&e.date!==last){
          const h=document.createElement("h3");h.textContent=friendly(e.date);pane.append(h);last=e.date;
        }
        const row=document.createElement("div");row.className="calEvent"+(e.premiere?" seasonStart":"");
        const title=document.createElement("button");title.className="calOpen";
        const it=e.it;
        const src=cover(it);
        title.innerHTML='<span class="calArt">'+(src?'<img loading="lazy" alt="" src="'+esc(src)+'" onerror="this.remove()">':"")+'</span><span class="calText"><strong>'+esc(it.title)+'</strong><span>'+esc(e.label)+'</span><small>'+esc([CAT_LABELS[it.category],hour(e),e.source].filter(Boolean).join(" · "))+'</small></span><span class="calWhen">'+countdown(e)+'</span>';
        title.onclick=()=>openDetail(it.id);row.append(title);
        if(e.manual){
          const edit=document.createElement("button");edit.className="icon-btn";edit.innerHTML=icons.pen;
          edit.title="Modifier la date · "+it.title;edit.setAttribute("aria-label",edit.title);
          edit.onclick=()=>add(it.id,e);row.append(edit);
        }
        pane.append(row);
      }
      $("calExport").disabled=!activeRows.length;
      $("calExport").title="Exporter les sorties actuellement affichées";
      $("calRefresh").disabled=busy||!navigator.onLine;
      $("calNew").disabled=!rowsNow().length;
      $("calState").textContent=!navigator.onLine?"Hors connexion · Dates enregistrées":lastMessage||"AniList sans clé · Films et séries via TMDB";
    }
    function add(id,e){
      if(!rowsNow().length)return;
      editing=e||null;
      $("dateForm").reset();$("dateError").hidden=true;
      $("dateHeading").textContent=e?"Modifier la date":"Ajouter une date";
      $("dateDay").value=e?.date||(view()==="calendar"?(selected||(today()>=bounds()[0]&&today()<=bounds()[1]?today():focus)):today());
      $("dateLabel").value=e?.label||"";
      $("dateRemove").hidden=!e;
      $("dateTitle").disabled=!!e;$("dateSearch").hidden=!!e;
      const choices=rowsNow().slice().sort((a,b)=>a.title.localeCompare(b.title,"fr"));
      const fill=()=>{
        const q=$("dateSearch").value;
        const select=$("dateTitle");
        // Conserver le bouton du sélecteur lors du filtrage des titres.
        const options=document.createDocumentFragment();
        options.append(new Option("Sélectionne un titre",""));
        for(const it of choices)if(!q||matches(it,q))options.append(new Option(it.title+" · "+CAT_LABELS[it.category]+(it.year?" ("+it.year+")":""),String(it.id)));
        select.replaceChildren(...select.querySelectorAll("button"),options);
        if(id!=null&&!q)select.value=String(id);
        else if(select.options.length===2)select.selectedIndex=1;
      };
      $("dateSearch").oninput=fill;fill();
      showPopup("dateOverlay",id!=null?"dateDay":"dateSearch");
    }
    async function commit(remove=false){
      const el=$("dateError");
      const fail=msg=>{el.hidden=false;el.textContent=msg;};
      const it=rowsNow().find(r=>String(r.id)===$("dateTitle").value);
      if(!it||editing&&editing.it!==it)return fail("La fiche a changé. Ferme et rouvre le calendrier.");
      const date=$("dateDay").value,label=$("dateLabel").value.trim()||"Sortie";
      const entries=manual(it).filter(d=>!editing||d.uid!==editing.uid);
      if(remove&&!confirm("Supprimer cette date de la fiche ?"))return;
      if(!remove){
        if(!valid(date))return fail("Choisis une date valide.");
        if(entries.some(d=>d.date===date&&d.label===label))return fail("Cette date existe déjà pour ce titre.");
        entries.push({uid:editing?.uid||crypto.randomUUID(),date,label});
      }
      $("dateForm").inert=true;
      try{
        await write({put:[{...it,calendarDates:entries}],guard:list=>{
          if(!list.includes(it))throw Error("Fiche déjà modifiée. Rouvre le calendrier.");
        }});
        hidePopup();focus=date;selected=remove?"":date;$("calFilter").value="";
        renderLibrary();go("calendar");
        toast(remove?"Date supprimée":"Date enregistrée");
      }catch(err){fail(failureMessage(err));}
      finally{$("dateForm").inert=false;}
    }
    const ttl=12*3600000;
    async function request(url,options={}){
      const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
      try{
        const r=await media.request(url,{...options,signal:abort.signal,cache:"no-store"});
        if(!r.ok)throw Object.assign(Error(),{status:r.status});
        return await r.json();
      }finally{clearTimeout(timer);}
    }
    function remember(it,dates){
      const k=sourceKey(it);
      const old=(cache[k]?.dates||[]).filter(d=>d.date<today()&&diff(today(),d.date)<90&&!dates.some(n=>n.uid===d.uid));
      cache[k]={checked:Date.now(),dates:[...old,...dates]};
    }
    async function animeBatch(batch){
      const ids=[...new Set(batch.map(it=>Number(it.externalId)))];
      const read=async extended=>{
        const extra=extended?"airingSchedule(notYetAired:true,perPage:8,sort:TIME){nodes{airingAt episode}}":"";
        const query="query Dates($ids:[Int]){Page(perPage:25){media(type:ANIME,id_in:$ids){id episodes status nextAiringEpisode{airingAt episode} "+extra+"}}}";
        const response=await request("https://graphql.anilist.co",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({query,variables:{ids}})});
        if(response.errors||!Array.isArray(response.data?.Page?.media))throw Object.assign(Error(),{status:400});
        return response.data.Page.media;
      };
      let data;
      try{data=await read(true);}catch(e){if(e.status!==400)throw e;data=await read(false);}
      let missing=0;
      for(const it of batch){
        const m=data.find(m=>m.id===Number(it.externalId));
        if(!m){missing++;continue;}
        if(prefs.track)changes.push([it,m]);
        const dates=new Map();
        for(const n of [...(m.airingSchedule?.nodes||[]),m.nextAiringEpisode]){
          const ts=n?.airingAt*1000;
          if(!Number.isFinite(ts)||ts<=0||!Number.isInteger(n.episode)||n.episode<1)continue;
          const date=day(new Date(ts));
          if(!valid(date)||diff(date,today())>90)continue;
          dates.set(n.episode,{at:ts,date,uid:"ep"+n.episode,episode:true,label:"Épisode "+n.episode});
        }
        remember(it,[...dates.values()]);
      }
      return missing;
    }
    async function tmdb(it){
      const tv=it.category==="serie";
      const url=new URL("https://api.themoviedb.org/3/"+(tv?"tv":"movie")+"/"+it.externalId);
      url.search=new URLSearchParams({language:"fr-FR",api_key:settings.tmdbKey});
      const latest=tv&&Array.isArray(it.seasonsData)?it.seasonsData.at(-1):null;
      const season=Number(latest?.season);
      const seasonPath=Number.isInteger(season)&&season>0&&Number(latest.total)<=55&&!media.managed("tmdb")?"season/"+season:"";
      if(seasonPath)url.searchParams.set("append_to_response",seasonPath);
      let r;
      try{r=await request(url.href);}
      catch(error){
        if(!seasonPath||![400,404].includes(error.status))throw error;
        url.searchParams.delete("append_to_response");
        r=await request(url.href);
      }
      if(!tv){
        const date=r.release_date;
        remember(it,valid(date)&&diff(date,today())<=90?[{date,label:"Sortie du film",uid:"film"}]:[]);
        return;
      }
      const dates=new Map();
      function episode(s,n,date,name){
        if(!valid(date)||diff(date,today())>90||diff(today(),date)>90||!Number.isInteger(s)||!Number.isInteger(n)||s<1||n<1)return;
        const uid="s"+s+"e"+n,premiere=n===1&&s>1;
        const label=(premiere?"Nouvelle saison · ":"")+"S"+pad(s)+" E"+pad(n)+(name?" · "+String(name).slice(0,100):"");
        dates.set(uid,{date,label,uid,premiere,episode:true});
      }
      for(const s of r.seasons||[]){
        if(s.season_number>1&&valid(s.air_date)&&s.air_date>=today()&&diff(s.air_date,today())<=90){
          const uid="s"+s.season_number+"e1";
          dates.set(uid,{date:s.air_date,label:"Nouvelle saison · Saison "+s.season_number,uid,premiere:true,episode:true});
        }
      }
      if(seasonPath)for(const e of r[seasonPath]?.episodes||[]){
        if(e.air_date>=today())episode(e.season_number,e.episode_number,e.air_date,e.name);
      }
      if(prefs.track)changes.push([it,r]);
      const n=r.next_episode_to_air;
      if(n)episode(n.season_number,n.episode_number,n.air_date,n.name);
      remember(it,[...dates.values()]);
    }
    let retryAfter=0;
    function status(message){
      lastMessage=message;
      if(view()==="calendar")$("calState").textContent=message;
    }
    async function refresh(force=false){
      if(busy||!navigator.onLine||!force&&!prefs.auto||!force&&Date.now()<retryAfter)return;
      const candidates=rowsNow().filter(eligible);
      const needsKey=!settings.tmdbKey&&candidates.some(it=>it.source==="tmdb");
      const targets=candidates.filter(it=>(it.source==="anilist"||settings.tmdbKey)&&(force||!(Date.now()-cache[sourceKey(it)]?.checked<ttl)));
      if(!targets.length){
        if(force)status(needsKey?(media.managed("tmdb")?"Active ton compte dans Cloud pour les films et séries.":"Ajoute ta clé TMDB dans Réglages pour les films et séries."):"Aucun titre compatible à actualiser. Ajoute une date manuellement.");
        if(force&&view()==="calendar")show();
        return;
      }
      changes.length=0;busy=true;$("calRefresh").disabled=true;
      const anime=targets.filter(it=>it.source==="anilist"),movies=targets.filter(it=>it.source==="tmdb");
      let done=0,errors=0;
      const progress=()=>status("Actualisation · "+done+" / "+targets.length);
      progress();
      const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      async function run(list,batchSize,loadGroup){
        let failures=0;
        for(let i=0;i<list.length;i+=batchSize){
          if(!navigator.onLine||!force&&!prefs.auto){errors+=list.length-i;break;}
          const batch=list.slice(i,i+batchSize);
          try{errors+=await loadGroup(batch)||0;failures=0;}
          catch(err){
            if([401,403,429].includes(err.status)||++failures>=3){errors+=list.length-i;break;}
            errors+=batch.length;
          }
          done+=batch.length;progress();
          if(i+batchSize<list.length)await sleep(batchSize>1?2100:125);
        }
      }
      try{
        await Promise.all([run(anime,25,animeBatch),run(movies,1,group=>tmdb(group[0]))]);
        const keep=new Set(rowsNow().map(sourceKey));
        for(const k of Object.keys(cache))if(!keep.has(k))delete cache[k];
        const saved=store(key,cache);
        const total=targets.length-errors;
        const msg=[total+(total===1?" titre vérifié":" titres vérifiés")];
        if(prefs.track&&changes.length){
          try{
            const n=await tracking.apply(changes);
            if(n)msg.push(n===1?"1 fiche actualisée":n+" fiches actualisées");
          }catch{msg.push("Suivi à réessayer après modification");}
        }
        changes.length=0;
        if(errors){retryAfter=Date.now()+3600000;msg.push(errors+(errors===1?" échec":" échecs")+", anciennes dates conservées");}
        if(needsKey)msg.push(media.managed("tmdb")?"Vérifie ton compte dans Cloud":"Clé TMDB manquante pour les films et séries");
        if(!saved)msg.push("Stockage plein, dates non mémorisées");
        status(msg.join(" · "));
      }finally{
        busy=false;
        document.dispatchEvent(new Event("mw-dates"));
        if(view()==="calendar")show();
        checkAlerts();
      }
    }
    function alerts(){
      $("calTrack35").checked=prefs.track===true;
      $("calReturns").checked=prefs.returns===true;
      $("calAuto").checked=prefs.auto;$("calNotify").value=prefs.notify;
      $("calTime").value=prefs.time;$("calLead").value=String(prefs.lead);$("calOnlyFav").checked=prefs.favorites;
      $("calProviders").textContent="AniList · Animés sans clé. TMDB · Films et séries "+(media.managed("tmdb")?"avec ton compte vérifié.":settings.tmdbKey?"avec ta clé.":"si tu ajoutes une clé dans Réglages → Clés API.")+" Les autres titres acceptent des dates manuelles.";
      $("alertError").hidden=true;
      showPopup("alertOverlay");
    }
    async function saveAlerts(){
      const fail=msg=>{$("alertError").textContent=msg;$("alertError").hidden=false;};
      const next={track:$("calTrack35").checked,returns:$("calReturns").checked,auto:$("calAuto").checked,notify:$("calNotify").value,time:$("calTime").value,lead:Number($("calLead").value),favorites:$("calOnlyFav").checked};
      if(next.notify==="system"){
        try{
          if(!window.Notification||!navigator.serviceWorker?.controller||await Notification.requestPermission()!=="granted"||Notification.permission!=="granted")
            return fail("Notifications indisponibles. Autorise-les pour ce site ou choisis les rappels dans MiWatchList.");
        }catch{return fail("Notifications indisponibles sur cet appareil.");}
      }
      if(popup()!==$("alertOverlay"))return;
      if(!store(prefsKey,next))return fail("Stockage plein. Réglages non enregistrés.");
      if(next.track&&!prefs.track)for(const e of Object.values(cache))e.checked=0;
      const includeFinished=!prefs.returns&&next.returns;
      prefs=next;hidePopup();toast("Préférences enregistrées");
      if(includeFinished)for(const it of rowsNow())if(it.status==="termine"&&cache[sourceKey(it)])cache[sourceKey(it)].checked=0;
      if(view()==="calendar")show();
      refresh();checkAlerts();
    }
    function openCalendar(){
      if(popup()||selecting()||busyImport())return false;
      upcoming=false;focus=today();selected="";$("calFilter").value="";go("calendar");return true;
    }
    async function checkAlerts(){
      if(prefs.notify==="off"||document.hidden||popup()||busy||busyImport()||selecting())return;
      const now=new Date(),date=today(),seen=load(seenKey);
      const limit=shift(date,prefs.lead);
      const rows=events().filter(e=>e.date>=date&&e.date<=limit&&(!prefs.favorites||e.it.favorite)&&
        new Date(shift(e.date,-prefs.lead)+"T"+prefs.time)<=now);
      const token=e=>JSON.stringify([itemMergeKey(e.it),e.uid,e.date]);
      const due=rows.filter(e=>!seen[token(e)]);
      if(!due.length)return;
      const msg=due.length===1?due[0].it.title+" · "+due[0].label+" · "+countdown(due[0]):due.length+" sorties à consulter dans ton calendrier";
      const sent=Object.fromEntries(Object.entries(seen).filter(([,d])=>d>=date));
      for(const e of due)sent[token(e)]=e.date;
      if(!store(seenKey,sent)){status("Stockage plein. Impossible de mémoriser les rappels.");return;}
      if(prefs.notify==="system"&&window.Notification?.permission==="granted"){
        try{
          const reg=await navigator.serviceWorker.getRegistration();
          await reg.showNotification("MiWatchList",{body:msg,tag:"mi-releases",icon:new URL("assets/icon-192.png",document.baseURI).href,data:{type:"mi-release"}});
          return;
        }catch{}
      }
      toast(msg,{duration:10000,actionLabel:"Calendrier",onAction:()=>{if(openCalendar())jump(due[0].date,true);}});
    }
    // iCalendar. Dates sans heure en journées entières, horaires AniList en UTC.
    function download(){
      if(!activeRows.length)return;
      const stamp=d=>d.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
      const compact=s=>s.replace(/-/g,"");
      const clean=s=>s.replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/[,;]/g,ch=>"\\"+ch);
      const hash=s=>Array.from(s).reduce((v,ch)=>Math.imul(v^ch.codePointAt(0),16777619)>>>0,2166136261).toString(36);
      const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MiWatchList//Calendrier 2.6//FR","CALSCALE:GREGORIAN"];
      for(const e of activeRows){
        const summary=clean(e.it.title+" · "+e.label);
        lines.push("BEGIN:VEVENT","UID:"+hash(JSON.stringify([itemMergeKey(e.it),e.uid]))+"@miwatchlist.local","DTSTAMP:"+stamp(new Date()),"SUMMARY:"+summary);
        if(e.at)lines.push("DTSTART:"+stamp(new Date(e.at)));
        else lines.push("DTSTART;VALUE=DATE:"+compact(e.date),"DTEND;VALUE=DATE:"+compact(shift(e.date,1)));
        const when=new Date(shift(e.date,-prefs.lead)+"T"+prefs.time);
        if((!prefs.favorites||e.it.favorite)&&when>Date.now())lines.push("BEGIN:VALARM","ACTION:DISPLAY","TRIGGER;VALUE=DATE-TIME:"+stamp(when),"DESCRIPTION:"+summary,"END:VALARM");
        lines.push("END:VEVENT");
      }
      lines.push("END:VCALENDAR");
      const enc=new TextEncoder();
      const foldLine=line=>{
        let length=0,out="";
        for(const ch of line){
          const bytes=enc.encode(ch).length;
          if(length+bytes>75){out+="\r\n ";length=1;}
          out+=ch;length+=bytes;
        }
        return out;
      };
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([lines.map(foldLine).join("\r\n")+"\r\n"],{type:"text/calendar;charset=utf-8"}));
      a.download="MiWatchList-"+(selected||bounds()[0])+".ics";
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
    function tick(){
      if(document.hidden)return;
      const changed=lastDay!==today();
      if(changed&&focus===lastDay&&!selected)focus=today();
      lastDay=today();if(changed)document.dispatchEvent(new Event("mw-dates"));
      if(view()==="calendar"&&!popup()){
        if(changed||upcoming)show();
        else all("#calEvents .calWhen").forEach((el,i)=>{if(activeRows[i])el.textContent=countdown(activeRows[i]);});
      }
      refresh();checkAlerts();
    }
    function init(){
      for(const cat of ALL_CATEGORIES)$("calFilter").add(new Option(CAT_LABELS[cat],cat));
      $("calPrev").onclick=()=>move(-1);$("calNext").onclick=()=>move(1);
      $("calUpcoming").onclick=()=>{upcoming=!upcoming;selected="";show();};
      $("calToday").onclick=()=>jump(today());
      all("#calRange button").forEach(b=>b.onclick=()=>{upcoming=false;range=b.dataset.range;selected="";show();});
      $("calNew").onclick=()=>add();$("calFilter").onchange=show;
      $("dateForm").onsubmit=e=>{e.preventDefault();commit();};
      $("dateRemove").onclick=()=>commit(true);
      $("calAlerts").onclick=$("calSources").onclick=alerts;
      $("alertForm").onsubmit=e=>{e.preventDefault();saveAlerts();};
      $("calExport").onclick=download;
      $("calRefresh").onclick=()=>refresh(true);
      navigator.serviceWorker?.addEventListener("message",e=>{if(e.data==="OPEN_RELEASES")openCalendar();});
      addEventListener("storage",e=>{
        if(e.key===prefsKey)prefs={...defaults,...load(prefsKey)};
        if(e.key===key){cache=load(key);document.dispatchEvent(new Event("mw-dates"));if(view()==="calendar")show();}
      });
      addEventListener("online",()=>{if(view()==="calendar")show();tick();});
      addEventListener("offline",()=>{if(view()==="calendar")show();});
      document.addEventListener("visibilitychange",tick);
      setTimeout(tick,1200);setInterval(tick,60000);
    }
    function week(){
      const start=today(),end=shift(start,6);
      return events().filter(e=>e.date>=start&&e.date<=end).map(e=>({...e,
        when:[e.date===start?"Aujourd’hui":e.date===shift(start,1)?"Demain":fmt(e.date,{weekday:"short",day:"numeric",month:"short"}),hour(e)].filter(Boolean).join(" · ")}));
    }
    function openDay(date){
      $("calFilter").value="";upcoming=false;focus=date||today();selected=date||"";
      go("calendar");window.scrollTo({top:0,behavior:"instant"});
      if(date)$("calHeading").scrollIntoView({block:"center"});
    }
    return {init,show,next,add,week,openDay,hasDates:()=>Object.keys(cache).length>0};
}
