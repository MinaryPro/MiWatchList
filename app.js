(function(){
  "use strict";

  /* Le mode local et chaque compte ont leur propre espace. */
  const legacySession=localStorage.getItem("bobine_fb_auth");
  if(localStorage.getItem("mw22_auth")===null)localStorage.setItem("mw22_auth",legacySession||"null");
  let fbAuth=null;
  try{fbAuth=JSON.parse(localStorage.getItem("mw22_auth"));}catch{}
  for(const field of ["firebase_url","firebase_apikey","tmdb_key","rawg_key","youtube_key"]){
    if(localStorage.getItem("mw22_"+field)===null)localStorage.setItem("mw22_"+field,localStorage.getItem("bobine_"+field)||"");
  }
  const site=mwSite(fbAuth);
  const project=(localStorage.getItem("mw22_firebase_url")||"").trim().replace(/\/+$/,"");
  const scope=fbAuth?.uid?JSON.stringify([project,fbAuth.uid]):"local";
  const vault=createVault(scope);
  const ownKey=key=>"mw22_"+scope+"_"+key;
  function saveFbAuth(a){
    const current=JSON.parse(localStorage.getItem("mw22_auth")||"null");
    if((current?.uid||"")!==(fbAuth?.uid||""))throw Error("La session a changé. Recharge la page.");
    localStorage.setItem("mw22_auth",JSON.stringify(a));
    fbAuth=a;
  }
  window.addEventListener("storage",e=>{
    if(e.key==="mw22_auth"){
      const next=JSON.parse(e.newValue||"null");
      if(next?.uid!==fbAuth?.uid){location.reload();return;}
      const changed=next?.verified!==fbAuth?.verified;
      fbAuth=next;
      if(changed&&vault.state){accounts.paint();liveHome.configure();}
    }
    if(fbAuth?.uid&&e.key==="mw22_firebase_url"&&(e.newValue||"").replace(/\/+$/,"")!==project)location.reload();
  });
  const recovery35=createRecovery35({key:ownKey("pending35"),read:parseBackup,write,getRows:()=>items});
  let pendingWrites=0;
  async function write(op){
    pendingWrites++;
    try{return await commitOperation(op);}finally{pendingWrites--;}
  }
  async function commitOperation(op){
    const rows=await vault.write(op);
    items=vault.items;
    if(vault.state.dirty&&!op.remote){if(cloudEndpoint())setSyncStatus("pending");scheduleCloudSync();}
    return rows;
  }
  function failureMessage(err){
    return err?.name==="QuotaExceededError"?"Stockage plein. Exporte ta bibliothèque et libère de l’espace.":err?.message || "Écriture impossible.";
  }
  function report(err){health35.issue("Opération locale interrompue");toast(failureMessage(err),{duration:6500});}
  async function prepareVault(){
    await vault.open();
    if(vault.state.version)return;
    const migrated=localStorage.getItem("mw22_migrated");
    let old=[];
    let skipped=false;
    if(!migrated){
      try{old=await vault.legacy();}catch{
        toast("Lecture de l’ancienne collection impossible. Réessaie au prochain lancement ou importe son JSON.",{duration:9000});
        return;
      }
      if(old.length && fbAuth && !confirm("Copier les "+old.length+" titres de la version précédente dans l’espace de "+fbAuth.email+" ? Annule si ces titres ne sont pas à toi.")){
        old=[];skipped=true;
      }
    }
    await write({replace:old,init:true,remote:true});
    if(!migrated&&!skipped&&vault.items.length===old.length)localStorage.setItem("mw22_migrated","1");
    if(old.length)toast(old.length+" titres copiés de l’ancienne version",{duration:5000});
  }
  function fbErrorMessage(code){
    const map = {
      ADMIN_ONLY_OPERATION:"La création de comptes est désactivée sur ce projet.",
      EMAIL_EXISTS:"Un compte existe déjà avec cet email : utilise « Se connecter ».",
      EMAIL_NOT_FOUND:"Aucun compte avec cet email : utilise « Créer le compte ».",
      INVALID_PASSWORD:"Mot de passe incorrect.",
      INVALID_LOGIN_CREDENTIALS:"Email ou mot de passe incorrect.",
      WEAK_PASSWORD:"Mot de passe trop court (6 caractères minimum).",
      USER_DISABLED:"Ce compte est désactivé.",
      EXPIRED_OOB_CODE:"Ce lien a expiré. Demande un nouvel envoi.",
      INVALID_ID_TOKEN:"La session a expiré. Reconnecte-toi.",
      INVALID_EMAIL:"Adresse email invalide.",
      OPERATION_NOT_ALLOWED:"Active la méthode « E-mail/Mot de passe » dans Firebase → Authentification.",
      TOO_MANY_ATTEMPTS_TRY_LATER:"Trop de tentatives, réessaie dans quelques minutes.",
      API_KEY_INVALID:"Clé API Web invalide."
    };
    const c = String(code || "").split(" ")[0];
    return map[c] || "Le service de connexion est indisponible. Réessaie dans un instant.";
  }
  async function authCall(method,body){
    const res=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:"+method+"?key="+encodeURIComponent(settings.firebaseApiKey),{
      method:"POST",headers:{"Content-Type":"application/json","X-Firebase-Locale":"fr"},
      body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(18000)
    });
    const data=await res.json();
    if(!res.ok){
      const reason=data.error?.message;
      throw Object.assign(Error(fbErrorMessage(reason)),{reason});
    }
    return data;
  }
  async function fbAuthRequest(mode,email,password){
    const data=await authCall(mode==="signUp"?"signUp":"signInWithPassword",{email,password,returnSecureToken:true});
    if(!data.localId||!data.idToken||!data.refreshToken)throw Error("Connexion incomplète. Réessaie.");
    saveFbAuth({uid:data.localId,email:data.email||email,idToken:data.idToken,refreshToken:data.refreshToken,
      verified:false,expiresAt:Date.now()+(parseInt(data.expiresIn,10)||3600)*1000});
  }
  let refreshJob;
  async function fbEnsureToken(force=false){
    if(!fbAuth)throw Error("Connecte-toi à ton compte.");
    if(refreshJob)return refreshJob;
    if(!force&&Date.now()<fbAuth.expiresAt-60000)return fbAuth.idToken;
    const start=fbAuth;
    refreshJob=(async()=>{
      const res=await fetch("https://securetoken.googleapis.com/v1/token?key="+encodeURIComponent(settings.firebaseApiKey),{
        method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body:"grant_type=refresh_token&refresh_token="+encodeURIComponent(start.refreshToken),
        cache:"no-store",signal:AbortSignal.timeout(15000)
      });
      const data=await res.json();
      if(fbAuth?.uid!==start.uid)throw Error("La session a changé.");
      if(!res.ok){
        if(["TOKEN_EXPIRED","INVALID_REFRESH_TOKEN","USER_DISABLED","USER_NOT_FOUND"].includes(data.error?.message)
          &&fbAuth.refreshToken===start.refreshToken){
          sessionStorage.setItem("mw30_notice","Session expirée. Reconnecte-toi à ton compte.");
          saveFbAuth(null);location.reload();
        }
        throw Error("Session à vérifier. Réessaie dans un instant.");
      }
      if(!data.id_token||(data.user_id&&data.user_id!==start.uid))throw Error("Renouvellement de session refusé.");
      saveFbAuth({...fbAuth,idToken:data.id_token,refreshToken:data.refresh_token||start.refreshToken,
        expiresAt:Date.now()+(parseInt(data.expires_in,10)||3600)*1000});
      return fbAuth.idToken;
    })();
    try{return await refreshJob;}finally{refreshJob=null;}
  }

  // Les données de chaque utilisateur vivent sous /users/<uid>/library (protégées par les règles Firebase).
  function cloudEndpoint(){
    if(!settings.firebaseUrl || !settings.firebaseApiKey || !fbAuth || !fbAuth.uid) return null;
    const base = settings.firebaseUrl.trim().replace(/\/+$/, "");
    if(!base || !/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(base) || base!==project) return null;
    return `${base}/users/${encodeURIComponent(fbAuth.uid)}/library.json`;
  }
  async function cloudAuthedUrl(){
    const endpoint = cloudEndpoint();
    if(!endpoint) return null;
    const token = await fbEnsureToken();
    return `${endpoint}?auth=${encodeURIComponent(token)}`;
  }

  let cloudSyncTimer = null;
  let cloudSyncInProgress = false;

  let lastSyncError="",lastRead35=0,retries35=0;
  function setSyncStatus(state, detail){
    if(state==="ok")lastSyncError="";
    if(state==="error")lastSyncError=detail||"Synchronisation à vérifier";
    const el = document.getElementById("syncStatusText");
    if(!el) return;
    const now = vault.state.lastSync?displayDate(vault.state.syncedAt||vault.state.lastSync):"à jour";
    if(!navigator.onLine && cloudEndpoint())state="paused";
    const labels={off:"Bibliothèque locale",paused:vault.state.dirty?"Cloud en pause · Envoi en attente":"Cloud en pause",pending:"Envoi en attente",ok:"Synchronisé · "+now,syncing:"Synchronisation…",error:"À vérifier dans Cloud"};
    $("appSync").textContent=labels[state]||"";
    if(state==="paused"||state==="pending")el.textContent=labels[state];
    else if(state === "off") el.textContent = "";
    else if(state === "syncing") el.textContent = "☁ Synchronisation…";
    else if(state === "ok") el.textContent = `☁ Synchronisation • ${now}`;
    else if(state === "error") el.textContent = "⚠ Échec de synchronisation" + (detail ? " : " + detail : " (vérifie l'URL et les règles Firebase)");
  }

  // Un changement sur le serveur et un changement local simultanés nécessitent
  // une fusion explicite. Aucun envoi sans lecture conditionnelle préalable.
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden&&vault.state&&cloudEndpoint()&&!cloudSyncInProgress&&Date.now()-lastRead35>60000)scheduleCloudSync();
  });
  function scheduleCloudSync(){
    if(!cloudEndpoint())return;
    clearTimeout(cloudSyncTimer);
    if(!navigator.onLine)return;
    cloudSyncTimer=setTimeout(()=>reconcileCloudSync(),2500);
  }
  function itemMergeKey(it){
    return JSON.stringify([it.category,it.source,String(it.externalId??it.title)]);
  }
  function titleKey(it){
    const name=fold(it.title)||String(it.title).trim().toLowerCase();
    return JSON.stringify([it.category,name,String(it.year||""),fold(it.author||it.artist)]);
  }
  function mergeRows(local,incoming){
    const merged=local.slice();
    const keys=new Map(),titles=new Map();
    function index(it,i){
      if(it.externalId!=null)keys.set(itemMergeKey(it),i);
      titles.set(titleKey(it),i);
    }
    merged.forEach(index);
    let added=0,matched=0,distinct=0;
    for(const it of incoming){
      let i=it.externalId==null?undefined:keys.get(itemMergeKey(it));
      const sameName=titles.get(titleKey(it));
      if(i==null&&sameName!=null){
        const prev=merged[sameName];
        if(it.externalId!=null&&prev.externalId!=null)distinct++;
        else i=sameName;
      }
      if(i==null){index(it,merged.length);merged.push(it);added++;continue;}
      matched++;
      const existing=merged[i];
      merged[i]={...existing,lists:[...new Set([...(existing.lists||[]),...(it.lists||[])])]};
    }
    return {merged,added,matched,distinct};
  }
  // La révision évite une relecture complète. Un envoi reste conditionné à
  // l’ETag de la bibliothèque, jamais à la seule date de modification.
  let verified40=null;
  async function readLibrary40(url,manual){
    const stamp=vault.state.lastSync;
    const known=verified40?.stamp===stamp&&verified40.etag;
    if(!manual&&stamp&&vault.state.baseStamp===stamp&&(known||!vault.state.dirty)){
      const revision=new URL(url);
      revision.pathname=revision.pathname.replace(/library\.json$/,"library/lastModified.json");
      try{
        const r=await fetch(revision.href,{cache:"no-store",signal:AbortSignal.timeout(7000)});
        if(r.ok&&(await r.json())===stamp&&vault.state.lastSync===stamp){
          return {etag:known,payload:{lastModified:stamp}};
        }
      }catch{ /* Une lecture complète reste possible avec une ancienne configuration. */ }
    }
    const response=await fetch(url,{headers:{"X-Firebase-ETag":"true"},cache:"no-store",signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw new Error("Lecture Firebase refusée ("+response.status+")");
    const etag=response.headers.get("ETag"),payload=await response.json();
    verified40=payload?.lastModified&&etag?{stamp:payload.lastModified,etag}:null;
    return {etag,payload};
  }
  async function forceRefreshFromCloud(){return reconcileCloudSync(true);}
  async function reconcileCloudSync(manual=false){
    if(!cloudEndpoint()){
      setSyncStatus("off");
      if(manual)openSettings(2);
      return;
    }
    if(!navigator.onLine){setSyncStatus("paused");if(manual)toast("La synchronisation reprendra avec la connexion.");return;}
    if(cloudSyncInProgress){scheduleCloudSync();return;}
    if(editSession || importing || selectionMode){if(manual)toast("Termine la sélection ou la modification en cours.");scheduleCloudSync();return;}
    clearTimeout(cloudSyncTimer);
    cloudSyncInProgress=true;
    const btn=$("refreshCloudBtn");
    btn.classList.add("spinning");
    setSyncStatus("syncing");
    try{
      const initial=vault.state.version;
      const url=await cloudAuthedUrl();
      const {etag,payload}=await readLibrary40(url,manual);
      lastRead35=Date.now();
      if(initial!==vault.state.version || editSession || importing || selectionMode){scheduleCloudSync();return;}
      if(payload!==null && (typeof payload?.lastModified!=="string"||!payload.lastModified || (payload.items!=null&&!Array.isArray(payload.items))))throw new Error("Format cloud inattendu. Aucun envoi.");
      const remoteStamp=payload?.lastModified||"";
      const changed=remoteStamp!==vault.state.lastSync;
      const conflict=changed && (vault.state.dirty || (!vault.state.lastSync && items.length));
      const remoteNames=Array.isArray(payload?.names)?payload.names.filter(v=>typeof v==="string"):[];
      if(changed && payload){
        const incoming=parseBackup(JSON.stringify(payload.items||[]));
        if(conflict){
          if(!manual){
            setSyncStatus("error","Des deux côtés, les titres ont changé.");
            toast("Collection cloud différente. Vérifie la fusion.",{actionLabel:"Comparer",duration:9000,onAction:forceRefreshFromCloud});
            return;
          }
          const stored=await vault.readBase();
          const base=stored?.stamp===vault.state.lastSync?stored:null;
          const plan=mwMergePlan(items,incoming,base,vault.state.names,remoteNames);
          if(!await mwConfirmMerge(plan,!!base)){
            setSyncStatus("error","Comparaison en attente.");return;
          }
          if(editSession||importing||selectionMode)throw Error("Termine la modification puis recommence.");
          await write({replace:plan.rows(),reason:"Avant la fusion cloud",names:plan.names,expected:initial});
          clearTimeout(cloudSyncTimer);
          afterReplace();
        }else{
          if(!incoming.length&&items.length&&(!manual||!confirm("La bibliothèque distante est vide. Archiver ta bibliothèque locale puis appliquer cette suppression ?"))){
            setSyncStatus("error","Bibliothèque distante vide. Vérifie la synchronisation manuellement.");
            toast("Collection cloud vide. Synchronisation suspendue.");return;
          }
          await write({replace:incoming,names:remoteNames,reason:"Avant la synchronisation",remote:true,syncStamp:remoteStamp,expected:initial});
          afterReplace();
          setSyncStatus("ok");toast("Bibliothèque synchronisée");
          return;
        }
      }else if(!vault.state.dirty && (payload||!items.length&&!vault.state.names.length)){
        if(payload&&vault.state.baseStamp!==remoteStamp){
          await write({remote:true,syncStamp:remoteStamp,expected:initial,syncBase:{stamp:remoteStamp,items:parseBackup(JSON.stringify(payload.items||[])),names:remoteNames}});
        }
        retries35=0;
        setSyncStatus("ok");
        if(manual)toast("Bibliothèque à jour");
        return;
      }
      if(!etag)throw new Error("Version Firebase non vérifiable. Aucun envoi.");
      if(!payload && vault.state.lastSync && (!manual||!confirm("Sauvegarde absente du cloud. Envoyer la collection locale ?")))throw new Error("Envoi suspendu. Vérifie ta base Firebase.");
      const version=vault.state.version;
      const lastModified=new Date(Math.max(Date.now(),(Date.parse(remoteStamp)||0)+1)).toISOString();
      const body=JSON.stringify({items,names:vault.state.names,lastModified});
      let put;
      try{
        // Demander la version sur le GET uniquement. Le PUT reste conditionnel.
        put=await fetch(url,{method:"PUT",signal:AbortSignal.timeout(30000),
          headers:{"Content-Type":"application/json","if-match":etag},body});
      }catch(err){
        health35.upload(null,body,err.name==="TimeoutError"?"Délai dépassé":"Connexion interrompue");
        throw err;
      }
      verified40=null;
      if(!put.ok){
        // Une réponse 412 peut contenir toute la collection distante.
        let reason="";
        if(put.status===400){
          try{reason=mwUploadReason((await put.json())?.error);}catch{}
        }
        health35.upload(put.status,body,reason);
        if(put.status===412)throw new Error("Le cloud a changé. Relance la fusion.");
        throw new Error("Échec de l’envoi ("+put.status+"). Voir Réglages → App → Diagnostic.");
      }
      health35.upload(put.status);
      const newTag=put.headers.get("ETag");
      if(newTag&&newTag!==etag)verified40={stamp:lastModified,etag:newTag};
      if(version===vault.state.version)await write({syncStamp:lastModified,remote:true,expected:version});
      else {setSyncStatus("pending");scheduleCloudSync();return;}
      retries35=0;
      setSyncStatus("ok");
      if(manual)toast("Bibliothèque synchronisée");
    }catch(err){
      if(navigator.onLine&&(err.name==="TimeoutError"||err.name==="TypeError"||/\(5\d\d\)/.test(err.message))&&retries35<3){
        clearTimeout(cloudSyncTimer);
        cloudSyncTimer=setTimeout(()=>reconcileCloudSync(),5000*3**retries35++);
      }
      setSyncStatus("error",err.name==="TypeError"?"Connexion au cloud interrompue":err.message);
      health35.issue("Synchronisation interrompue");
      if(manual)toast(lastSyncError||"Synchronisation en attente");
    }finally{
      cloudSyncInProgress=false;
      btn.classList.remove("spinning");
    }
  }
  /* ===================== State ===================== */
  let items = [];
  let searchCategory = "film";
  let currentView = "library";
  let searchDebounce = null;
  let libraryFilterCat = "all";
  let selectionMode = false;
  let selectedIds = new Set();

  const ALL_CATEGORIES = ["film","serie","anime","jeu","musique","livre"];
  let categoryVisibility = {};
  try{
    categoryVisibility = JSON.parse(localStorage.getItem(ownKey("categories")) || localStorage.getItem("bobine_cat_visibility") || "{}");
  }catch(e){ categoryVisibility = {}; }
  ALL_CATEGORIES.forEach(c=>{ if(!(c in categoryVisibility)) categoryVisibility[c] = true; });

  let playlistNames = [];
  try{
    playlistNames = JSON.parse(localStorage.getItem(ownKey("playlists")) || (!fbAuth?localStorage.getItem("bobine_playlists"):null) || "[]");
  }catch(e){ playlistNames = []; }
  function savePlaylistNames(){
    localStorage.setItem(ownKey("playlists"), JSON.stringify(playlistNames));
  }
  function syncPlaylistNamesFromItems(){
    const known = new Set(playlistNames);
    items.filter(it=>it.category==="musique").forEach(it=>{
      (it.playlists||"").split(",").map(t=>t.trim()).filter(Boolean).forEach(t=>known.add(t));
    });
    playlistNames = [...known].sort((a,b)=>a.localeCompare(b));
    savePlaylistNames();
  }

  const media=createMedia(site,()=>fbAuth,fbEnsureToken);
  const settings = {
    get tmdbKey(){return media.access("tmdb");},
    get rawgKey(){return media.access("rawg");},
    get youtubeKey(){return media.access("youtube");},
    firebaseUrl: localStorage.getItem("mw22_firebase_url") || "",
    firebaseApiKey: localStorage.getItem("mw22_firebase_apikey") || ""
  };

  const STATUS_LABELS = {
    a_voir:"À voir", en_cours:"En cours", a_jour:"À jour", pause:"En pause", termine:"Terminé", abandonne:"Abandonné"
  };
  const STATUS_COLORS = {
    a_voir:"#0a84ff", en_cours:"#ff9f0a", a_jour:"#008f88", pause:"#8e8e93", termine:"#30d158", abandonne:"#ff453a"
  };
  const CAT_LABELS = { film:"Film", serie:"Série", anime:"Animé", jeu:"Jeu vidéo", musique:"Musique", livre:"Livre" };

  /* ===================== Toast ===================== */
  function toast(msg, opts){
    opts = opts || {};
    const t = document.getElementById("toast");
    document.getElementById("toastMessage").textContent = msg;
    const actionBtn = document.getElementById("toastAction");
    if(opts.actionLabel){
      actionBtn.textContent = opts.actionLabel;
      actionBtn.style.display = "inline-block";
      actionBtn.onclick = ()=>{
        if(opts.onAction) opts.onAction();
        t.classList.remove("show");
        clearTimeout(t._timer);
      };
    } else {
      actionBtn.style.display = "none";
      actionBtn.onclick = null;
    }
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(()=> t.classList.remove("show"), opts.duration || 2200);
  }

  /* ===================== Search APIs ===================== */
  async function searchTMDB(query, type, signal){ // type: 'movie' | 'tv'
    if(!settings.tmdbKey){ toast("Renseigne ta clé TMDB dans les paramètres (⚙)"); return []; }
    const url = `https://api.themoviedb.org/3/search/${type}?api_key=${encodeURIComponent(settings.tmdbKey)}&language=fr-FR&query=${encodeURIComponent(query)}`;
    const res = await media.request(url,{signal});
    if(!res.ok) throw new Error("TMDB error " + res.status);
    const data = await res.json();
    return (data.results||[]).slice(0,12).map(r=>({
      source:"tmdb", externalId:r.id, category: type==="movie" ? "film" : "serie",
      title: r.title || r.name,
      year: (r.release_date||r.first_air_date||"").slice(0,4),
      poster: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : null,
      overview: r.overview || "",
      rating: r.vote_average || null,
      genres: [],
      extra: {}
    }));
  }

  async function fetchTMDBDetails(id, type){
    if(!settings.tmdbKey) return {};
    try{
      const url = `https://api.themoviedb.org/3/${type}/${id}?api_key=${encodeURIComponent(settings.tmdbKey)}&language=fr-FR`;
      let d=cinema.cached({source:"tmdb",externalId:id,category:type==="movie"?"film":"serie"});
      if(!d){
        const res=await media.request(url,{signal:AbortSignal.timeout(9500)});
        if(!res.ok)return {};
        d=await res.json();
      }
      const seasonsList = (type === "tv" && Array.isArray(d.seasons))
        ? d.seasons.filter(s => s.season_number > 0 && s.episode_count > 0).map(s => ({
            season: s.season_number, name: s.name || `Saison ${s.season_number}`, total: s.episode_count
          }))
        : [];
      return {
        genres: (d.genres||[]).map(g=>g.name),
        runtime: d.runtime || (d.episode_run_time && d.episode_run_time[0]) || null,
        totalSeasons: d.number_of_seasons || null,
        totalEpisodes: d.number_of_episodes || null,
        seasonsList
      };
    }catch(e){ return {}; }
  }

  async function fetchSimilarTMDB(it){
    if(!settings.tmdbKey) return [];
    const type = it.category === "film" ? "movie" : "tv";
    const mapResults = (results) => (results||[]).slice(0,15).map(r=>({
      source:"tmdb", externalId:r.id, category: type==="movie" ? "film" : "serie",
      title: r.title || r.name, originalTitle:r.original_title||r.original_name,
      year: (r.release_date||r.first_air_date||"").slice(0,4),
      poster: r.poster_path ? `https://image.tmdb.org/t/p/w300${r.poster_path}` : null,
      overview: r.overview || "", rating: r.vote_average || null, genres: [], extra: {}
    }));
    // Écarte les entrées trop confidentielles/mal notées (souvent hors-sujet),
    // mais seulement s'il reste assez de résultats derrière, sinon on garde tout.
    const filterQuality = (list) => {
      const filtered = list.filter(r => r.rating === null || r.rating >= 5.5);
      return filtered.length >= 4 ? filtered.slice(0,10) : list.slice(0,10);
    };
    try{
      // "recommendations" se base sur les visionnages réels des utilisateurs TMDB
      // (les gens qui ont vu ce titre ont aussi vu...) : nettement plus pertinent
      // que "similar", qui ne fait que comparer genres/mots-clés et sort parfois
      // des titres sans rapport réel.
      const recoUrl = `https://api.themoviedb.org/3/${type}/${it.externalId}/recommendations?api_key=${encodeURIComponent(settings.tmdbKey)}&language=fr-FR`;
      const recoRes = await media.request(recoUrl,{signal:AbortSignal.timeout(7500)});
      if(recoRes.ok){
        const recoData = await recoRes.json();
        const mapped = mapResults(recoData.results);
        if(mapped.length) return filterQuality(mapped);
      }
      // Secours : certains titres (trop récents/confidentiels) n'ont pas assez
      // de données pour "recommendations" ; on retombe alors sur "similar".
      const simUrl = `https://api.themoviedb.org/3/${type}/${it.externalId}/similar?api_key=${encodeURIComponent(settings.tmdbKey)}&language=fr-FR`;
      const simRes = await media.request(simUrl,{signal:AbortSignal.timeout(7500)});
      if(!simRes.ok) return [];
      const simData = await simRes.json();
      return filterQuality(mapResults(simData.results));
    }catch(e){ return []; }
  }

  async function fetchSimilarRAWG(it){
    if(!settings.rawgKey) return [];
    try{
      const url = `https://api.rawg.io/api/games/${it.externalId}/suggested?key=${encodeURIComponent(settings.rawgKey)}&page_size=10`;
      const res = await media.request(url,{signal:AbortSignal.timeout(9000)});
      if(!res.ok) return [];
      const data = await res.json();
      return (data.results||[]).slice(0,10).map(r=>({
        source:"rawg", externalId:r.id, category:"jeu",
        title: r.name, originalTitle:r.name_original, year: (r.released||"").slice(0,4),
        poster: r.background_image || null, overview: "", rating: r.rating || null,
        genres: (r.genres||[]).map(g=>g.name), extra: { playtimeHint: r.playtime || null }
      }));
    }catch(e){ return []; }
  }

  async function fetchSimilarAniList(it){
    const gql = `
      query ($id: Int) {
        Media(id: $id, type: ANIME) {
          recommendations(sort: RATING_DESC, perPage: 10) {
            nodes {
              mediaRecommendation {
                id
                title { romaji english native }
                startDate { year }
                coverImage { large }
                duration
                genres
                episodes
              }
            }
          }
        }
      }`;
    try{
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",signal:AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ query: gql, variables: { id: parseInt(it.externalId) } })
      });
      if(!res.ok) return [];
      const json = await res.json();
      const nodes = (json.data && json.data.Media && json.data.Media.recommendations && json.data.Media.recommendations.nodes) || [];
      return nodes.filter(n=>n.mediaRecommendation).map(n=>{
        const m = n.mediaRecommendation;
        return {
          source:"anilist", externalId:m.id, category:"anime",
          aliases:[m.title?.romaji,m.title?.native,m.title?.english],
          title: (m.title && (m.title.english || m.title.romaji || m.title.native)) || "Sans titre",
          runtime: Number(m.duration)||null,
          year: m.startDate && m.startDate.year ? String(m.startDate.year) : "",
          poster: m.coverImage ? m.coverImage.large : null,
          overview: "", rating: null, genres: m.genres || [],
          extra: { totalEpisodes: m.episodes || null }
        };
      });
    }catch(e){ return []; }
  }

  const similarCache35=new Map();
  async function fetchSimilarFor(it){
    if(!/^\d+$/.test(it.externalId)||!["tmdb","rawg","anilist"].includes(it.source))return [];
    const key=itemMergeKey(it);
    const cached=similarCache35.get(key);
    if(cached&&Date.now()-cached.at<900000)return cached.task;
    if(!navigator.onLine)return [];
    const task=loadSimilar35(it);
    if(similarCache35.size>=32)similarCache35.delete(similarCache35.keys().next().value);
    similarCache35.set(key,{at:Date.now(),task});
    try{
      const rows=await task;
      if(!rows.length)similarCache35.delete(key);
      return rows;
    }catch(err){similarCache35.delete(key);throw err;}
  }
  async function loadSimilar35(it){
    if(it.category === "film" || it.category === "serie") return fetchSimilarTMDB(it);
    if(it.category === "jeu") return fetchSimilarRAWG(it);
    if(it.category === "anime") return fetchSimilarAniList(it);
    return [];
  }

  async function fetchNextEpisode(it){
    if(it.category !== "serie" || it.source!=="tmdb" || !/^\d+$/.test(it.externalId) || !settings.tmdbKey || !navigator.onLine) return null;
    try{
      const url = `https://api.themoviedb.org/3/tv/${it.externalId}?api_key=${encodeURIComponent(settings.tmdbKey)}&language=fr-FR`;
      const res = await media.request(url);
      if(!res.ok) return null;
      const d = await res.json();
      const n = d.next_episode_to_air;
      if(!n || !n.air_date) return null;
      return { season: n.season_number, episode: n.episode_number, airDate: n.air_date, name: n.name };
    }catch(e){ return null; }
  }

  async function searchAniList(query,signal){
    const gql = `
      query ($search: String) {
        Page(perPage: 12) {
          media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
            id
            title { romaji english }
            startDate { year }
            coverImage { large }
            duration
            description(asHtml: false)
            averageScore
            genres
            episodes
          }
        }
      }`;
    let res;
    try{
      res = await fetch("https://graphql.anilist.co", {
        method: "POST",signal,
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ query: gql, variables: { search: query } })
      });
    }catch(networkErr){
      throw new Error("Impossible de joindre AniList (connexion réseau)");
    }
    if(res.status === 429){
      throw new Error("Trop de recherches trop vite (limite AniList). Attends quelques secondes et réessaie.");
    }
    if(!res.ok) throw new Error("AniList a renvoyé une erreur (" + res.status + ")");
    const json = await res.json();
    const media = (json.data && json.data.Page && json.data.Page.media) || [];
    return media.map(m=>({
      source:"anilist", externalId:m.id, category:"anime",
      title: (m.title && (m.title.english || m.title.romaji)) || "Sans titre",
      runtime: Number(m.duration)||null,
      year: m.startDate && m.startDate.year ? String(m.startDate.year) : "",
      poster: m.coverImage ? m.coverImage.large : null,
      overview: (m.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      rating: m.averageScore ? m.averageScore / 10 : null,
      genres: m.genres || [],
      extra: { totalEpisodes: m.episodes || null }
    }));
  }

  async function searchRAWG(query,signal){
    if(!settings.rawgKey){ toast("Renseigne ta clé RAWG dans les paramètres (⚙)"); return []; }
    const url = `https://api.rawg.io/api/games?key=${encodeURIComponent(settings.rawgKey)}&search=${encodeURIComponent(query,signal)}&page_size=12`;
    const res = await media.request(url,{signal});
    if(!res.ok) throw new Error("RAWG error " + res.status);
    const data = await res.json();
    return (data.results||[]).map(r=>({
      source:"rawg", externalId:r.id, category:"jeu",
      title: r.name,
      year: (r.released||"").slice(0,4),
      poster: r.background_image || null,
      overview: "",
      rating: r.rating || null,
      genres: (r.genres||[]).map(g=>g.name),
      extra: { playtimeHint: r.playtime || null }
    }));
  }

  // Open Library : gratuit, sans clé API.
  async function searchOpenLibraryRaw(query,signal){
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query,signal)}&limit=14&fields=key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject`;
    let res;
    try{
      res = await fetch(url,{signal});
    }catch(networkErr){
      throw new Error("Impossible de joindre Open Library (connexion réseau)");
    }
    if(!res.ok) throw new Error("Open Library a renvoyé une erreur (" + res.status + ")");
    const data = await res.json();
    return (data.docs||[]).slice(0,14).map(d=>({
      source:"openlibrary", externalId:(d.key||"").replace("/works/",""), category:"livre",
      title: d.title || "Sans titre",
      year: d.first_publish_year ? String(d.first_publish_year) : "",
      poster: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
      overview: "",
      rating: null,
      genres: (d.subject||[]).slice(0,3),
      extra: { author: (d.author_name||[]).slice(0,2).join(", "), totalPages: d.number_of_pages_median || null }
    }));
  }

  // Google Books : gratuit, sans clé API. Open Library indexe surtout les
  // catalogues de bibliothèques et rate souvent les livres auto-édités ou à
  // faible tirage (fréquent en français) ; Google Books couvre bien mieux
  // ce cas de figure, d'où la combinaison des deux sources.
  async function searchGoogleBooksRaw(query,signal){
    const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query,signal)}&maxResults=16`;
    let res;
    try{
      res = await fetch(url,{signal});
    }catch(networkErr){
      throw new Error("Impossible de joindre Google Books (connexion réseau)");
    }
    if(!res.ok) throw new Error("Google Books a renvoyé une erreur (" + res.status + ")");
    const data = await res.json();
    return (data.items||[]).map(item=>{
      const v = item.volumeInfo || {};
      const img = v.imageLinks || {};
      let poster = img.thumbnail || img.smallThumbnail || null;
      if(poster) poster = poster.replace(/^http:\/\//, "https://");
      return {
        source:"googlebooks", externalId:item.id, category:"livre",
        title: v.title || "Sans titre",
        year: v.publishedDate ? v.publishedDate.slice(0,4) : "",
        poster,
        overview: v.description || "",
        rating: v.averageRating || null,
        genres: v.categories || [],
        extra: { author: (v.authors||[]).slice(0,2).join(", "), totalPages: v.pageCount || null }
      };
    });
  }

  function normalizeBookTitle(t){
    return (t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
  }

  // Interroge Open Library et Google Books en parallèle, puis fusionne en
  // évitant les doublons (même titre trouvé dans les deux sources).
  async function searchLivre(query,signal){
    const [olOutcome, gbOutcome] = await Promise.allSettled([
      searchOpenLibraryRaw(query,signal),
      searchGoogleBooksRaw(query,signal)
    ]);
    const olResults = olOutcome.status === "fulfilled" ? olOutcome.value : [];
    const gbResults = gbOutcome.status === "fulfilled" ? gbOutcome.value : [];
    if(olOutcome.status === "rejected" && gbOutcome.status === "rejected"){
      throw new Error("Impossible de joindre Open Library et Google Books (connexion réseau)");
    }
    const seen = new Set();
    const merged = [];
    olResults.forEach(r=>{
      const key = normalizeBookTitle(r.title);
      if(seen.has(key)) return;
      seen.add(key);
      merged.push(r);
    });
    gbResults.forEach(r=>{
      const key = normalizeBookTitle(r.title);
      if(seen.has(key)) return;
      seen.add(key);
      merged.push(r);
    });
    return merged.slice(0,16);
  }

  // Détails complémentaires d'une œuvre Open Library (résumé), récupérés
  // seulement à l'ajout (pas pendant la recherche, pour rester léger).
  // Google Books fournit déjà le résumé directement dans les résultats de
  // recherche, donc pas besoin d'appel supplémentaire pour cette source.
  async function fetchOpenLibraryDetails(workId){
    if(!workId) return {};
    try{
      const url = `https://openlibrary.org/works/${encodeURIComponent(workId)}.json`;
      const res = await fetch(url);
      if(!res.ok) return {};
      const d = await res.json();
      const desc = typeof d.description === "string" ? d.description : (d.description && d.description.value) || "";
      return { overview: desc };
    }catch(e){ return {}; }
  }

  function decodeHtmlEntities(str){
    const txt = document.createElement("textarea");
    txt.innerHTML = str || "";
    return txt.value;
  }

  async function searchYouTubeMusic(query,signal){
    if(!settings.youtubeKey){ toast("Renseigne ta clé YouTube Data API dans les paramètres (⚙)"); return []; }
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=12&q=${encodeURIComponent(query,signal)}&key=${encodeURIComponent(settings.youtubeKey)}`;
    let res;
    try{
      res = await media.request(url,{signal});
    }catch(networkErr){
      throw new Error("Impossible de joindre YouTube : " + networkErr.message);
    }
    if(!res.ok){
      let msg = "YouTube a renvoyé une erreur (" + res.status + ")";
      try{
        const errJson = await res.json();
        if(errJson.error && errJson.error.message) msg += " : " + errJson.error.message;
      }catch(e){}
      throw new Error(msg);
    }
    const data = await res.json();
    return (data.items||[]).map(item=>{
      const thumbs = item.snippet.thumbnails || {};
      const thumb = thumbs.high || thumbs.medium || thumbs.default || null;
      return {
        source:"youtube", externalId:item.id.videoId, category:"musique",
        title: decodeHtmlEntities(item.snippet.title),
        year: (item.snippet.publishedAt||"").slice(0,4),
        poster: thumb ? thumb.url : null,
        overview: decodeHtmlEntities(item.snippet.description||""),
        rating: null,
        genres: [],
        extra: { artist: decodeHtmlEntities(item.snippet.channelTitle||""), album: "", durationMs: null, videoId: item.id.videoId }
      };
    });
  }

  /* Navigation, sélection éditoriale et recherche locale */
  const $ = id=>document.getElementById(id);
  const all = selector=>[...document.querySelectorAll(selector)];
  const icons = {
  "home": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 10 12 2.8 21 10v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z\"/></svg>",
  "library": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 4v16M7 4v16M11 4v16M15 4l5 16\"/></svg>",
  "stats": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 20V10m7 10V4m7 16v-7\"/></svg>",
  "plus": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 12h14M12 5v14\"/></svg>",
  "left": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m15 6-6 6 6 6\"/></svg>",
  "right": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m9 6 6 6-6 6\"/></svg>",
  "heart": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20.5 5.5a5.5 5.5 0 0 0-7.8 0L12 6.3l-.7-.8a5.5 5.5 0 1 0-7.8 7.8L12 21l8.5-7.7a5.5 5.5 0 0 0 0-7.8Z\"/></svg>",
  "info": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.4\"/></svg>",
  "spark": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9.5 5C10.7 11 11 11.6 17 13c-6 1.4-6.3 2-7.5 8C8 15 8 14.4 2 13c6-1.4 6-2 7.5-8ZM19 2v6m-3-3h6\"/></svg>",
  "pen": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M14 5l5 5m-9 10H4v-6L16 2a2 2 0 0 1 2.8 0L22 5.2a2 2 0 0 1 0 2.8L10 20ZM14 20h8\"/></svg>",
  "search": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0ZM16 16l5 5\"/></svg>",
  "upload": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 16v4h16v-4M12 15V3m-5 5 5-5 5 5\"/></svg>",
  "check": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m4 12 5 5L20 6\"/></svg>",
  "film": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 10h18v10H3zM3 10 2 6l18-4 1 4zM7 5l3 3m3-4 3 3\"/></svg>",
  "serie": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 5h20v13H2zM8 21h8\"/></svg>",
  "anime": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 2l3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z\"/></svg>",
  "jeu": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8 6h8c4 0 4 2 6 11 0 4-3 4-6-1H8c-3 5-6 5-6 1C4 8 4 6 8 6Zm-2 5h4m-2-2v4m7-1h.2M18 10h.2\"/></svg>",
  "musique": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 17V6l12-3v12M9 10l12-3M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0ZM21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Z\"/></svg>",
  "livre": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15\"/></svg>",
  "all": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z\"/></svg>",
  "gear": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 005 15a1.65 1.65 0 00-1.51-1H3.4a2 2 0 110-4h.09A1.65 1.65 0 005 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 5c.6-.25 1-.84 1-1.51V3.4a2 2 0 114 0v.09c0 .67.4 1.26 1 1.51.62.26 1.35.13 1.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06c-.46.47-.59 1.2-.33 1.82.25.6.84 1 1.51 1H21a2 2 0 110 4h-.09c-.67 0-1.26.4-1.51 1z\"/></svg>"
};
  const assets = {
  "aot": "assets/aot.webp",
  "arcane2": "assets/arcane2.webp",
  "bad": "assets/bad.webp",
  "bat": "assets/bat.webp",
  "blade": "assets/blade.webp",
  "dark": "assets/dark.webp",
  "death": "assets/death.webp",
  "demon": "assets/demon.webp",
  "dune": "assets/dune.webp",
  "frieren": "assets/frieren.webp",
  "h10": "assets/h10.webp",
  "h12": "assets/h12.webp",
  "h15": "assets/h15.webp",
  "h17": "assets/h17.webp",
  "h3": "assets/h3.webp",
  "incep": "assets/incep.webp",
  "inter": "assets/inter.webp",
  "last": "assets/last.webp",
  "opp": "assets/opp.webp",
  "queens": "assets/queens.webp",
  "sever": "assets/sever.webp",
  "spider": "assets/spider.webp",
  "spirited": "assets/spirited.webp",
  "yourname": "assets/yourname.webp"
};
  const catalog=mwCatalog;
  const features = [["inter","h3"],["bat","h10"],["spider","h15"],["incep","h12"],["opp","h17"]];
  const fold = value=>String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");
  function matches(it,q){return libraryTools.matches(it,q);}
  const builtinCovers=new Map(catalog.filter(x=>x.poster).map(x=>[x.poster,assets[x.key]]));
  function cover(it){
    return builtinCovers.get(it.poster)||it.poster||"";
  }
  function meta(r){
    const duration=r.runtime ? (r.runtime<60?r.runtime+" min":Math.floor(r.runtime/60)+" h"+(r.runtime%60?" "+String(r.runtime%60).padStart(2,"0"):"")) : "";
    return [CAT_LABELS[r.category],r.year,duration,r.genres?.[0]].filter(Boolean).map(escapeHtml).join('<i></i>');
  }
  let featureIndex=0, discoverKind="all", favOnly=false, searchToken=0;
  let activePopup=null, previousFocus=null,findScroll=0;
  function showPopup(id,focus){
    $("toast").classList.remove("show");
    if(activePopup?.id==="tonightOverlay"&&id!=="tonightOverlay")tonight.cancel();
    if(activePopup?.id==="settingsOverlay"&&id!=="settingsOverlay")accounts.clear();
    if(activePopup&&activePopup.id!==id){
      if(activePopup.id==="findOverlay")findScroll=activePopup.scrollTop;
      universal.leave(activePopup.id,id);
    }
    if(!activePopup) previousFocus=document.activeElement;
    if(activePopup && activePopup.id!==id) activePopup.classList.remove("open");
    activePopup=$(id);
    activePopup.classList.add("open");
    activePopup.scrollTop=0;
    document.body.classList.add("overlay-open");
    for(const node of all("header,main,.bulk-bar")) node.inert=true;
    const target=focus?$(focus):activePopup.querySelector(".close-x");
    target?.focus({preventScroll:true});
  }
  function hidePopup(){
    if(!activePopup)return;
    if(activePopup.id==="tonightOverlay")tonight.cancel();
    if(activePopup.id==="profileOverlay")closeProfile();
    if(activePopup.id==="settingsOverlay")accounts.clear();
    if(editSession && activePopup.id==="detailOverlay"){finishEditor();return;}
    if(activePopup.id==="reviewOverlay" && resolveImport){resolveImport(null);resolveImport=null;}
    if(["importOverlay","reviewOverlay"].includes(activePopup.id))$("jsonText").value="";
    clearTimeout(searchDebounce);
    searchToken++;
    const back=universal.leave(activePopup.id);
    activePopup.classList.remove("open");
    if(back){
      activePopup=null;
      const before=previousFocus;
      showPopup("findOverlay","findInput");
      previousFocus=before;$("findOverlay").scrollTop=findScroll;
      return;
    }
    activePopup=null;
    document.body.classList.remove("overlay-open");
    for(const node of all("header,main,.bulk-bar"))node.inert=false;
    if(previousFocus?.isConnected) previousFocus.focus({preventScroll:true});
  }
  function mark(selector,filter){
    all(selector).forEach((b,i)=>{
      const active=filter(b,i);
      b.classList.toggle("active",active);
      b.setAttribute("aria-pressed",active);
    });
  }
  function go(view,scroll=true){
    if(selectionMode && view!=="library") toggleSelectionMode(true);
    const targetY=scroll?experience35.position(currentView,view):0;
    currentView=view;
    mark(".view-tab",b=>b.dataset.view===view);
    for(const id of ["library","home","stats","lists","calendar"]) $(id+"View").style.display=id===view?"block":"none";
    $(view==="home"?"homeResume":"libResume").append($("resumeSection"));
    if(view==="calendar")agenda.show();
    if(view==="stats")renderStats();
    if(view==="lists")renderLists();
    if(view==="library")renderLibrary();
    if(view==="home"){visitHome();renderResumeSection();requestAnimationFrame(checkArrows);}
    if(scroll){
      window.scrollTo({top:targetY,behavior:"instant"});
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
        const pane=$(view+"View");
        if(view!=="library"||items.length<150)pane.animate?.([{opacity:0.72,transform:"translateY(4px)"},{opacity:1,transform:"translateY(0)"}],{duration:155,easing:"ease-out"});
      }
    }
  }
  let highlights=features.map(([k,art])=>({...catalog.find(r=>r.key===k),art})),suggestions=catalog;
  let pickMap=new Map(catalog.map(r=>[r.key,r])),feedState=null;
  const seenKey=ownKey("includeSeen");
  let includeSeen=localStorage.getItem(seenKey)==="1";
  const recommendations=createRecommendations(()=>items,fold,()=>includeSeen);
  const liveHome=createDiscovery({
    fetch:media.request,catalog,features,fold,recommendations,readKey:()=>settings.tmdbKey,
    items:()=>items,mode:()=>profile.discovery,
    onChange({slides,picks}){
      const previous=currentPick()?.key;
      $("headliner").hidden=!slides.length||profile.hidden.includes("headliner");
      highlights=slides;suggestions=picks;
      pickMap=new Map(picks.map(r=>[r.key,r]));
      $("dots").replaceChildren();
      slides.forEach((r,i)=>{
        const btn=document.createElement("button");
        btn.setAttribute("aria-label",r.title);
        btn.onclick=()=>featureAt(i);$("dots").append(btn);
      });
      const keep=slides.findIndex(r=>r.key===previous);
      const preserve=keep>=0&&(slides[keep].live||!slides[0].live)&&profile.discovery!=="taste";
      featureAt(preserve?keep:0);
      showPicks();
    },
    onStatus(state){feedState=state;feedNotice();}
  });
  function feedNotice(){
    const personal=discoverKind==="personal";
    $("feedNote").hidden=personal;
    $("tasteNote").hidden=$("tasteMore").hidden=!personal;
    if(personal){$("feedKeys").hidden=true;return;}
    if(!feedState)return;
    const {loading,available,failures,hasKey,time}=feedState;
    const local=profile.discovery==="local",btn=$("refreshHome");
    btn.hidden=local;
    btn.disabled=loading||!navigator.onLine;
    btn.classList.toggle("spinning",loading);
    const el=$("feedNote");
    const names={film:"Films",serie:"Séries",anime:"Animés"};
    const missing=failures.map(f=>names[f.kind]).join(", ");
    const messages=[];
    const visible=suggestions.filter(r=>discoverKind==="all"||r.category===discoverKind);
    const sources=new Set(visible.map(providerLabel));
    if(loading&&!local)messages.push("Actualisation…");
    else if(!navigator.onLine&&!local)messages.push("Hors connexion");
    else if(profile.discovery==="taste"&&available.length)messages.push("Pour moi");
    messages.push([...sources].join(" · ")||"Aucun nouveau titre dans cette sélection");
    if(time&&!loading&&visible.some(r=>r.live)){
      const date=new Date(time);
      messages.push(date.toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}));
    }
    if(failures.length&&!loading&&navigator.onLine){
      if(failures.some(f=>f.reason==="401"))messages.push(media.managed("tmdb")?"Accès TMDB à vérifier":"Clé TMDB à vérifier");
      else if(failures.some(f=>f.reason==="429"))messages.push("Limite atteinte, réessaie plus tard");
      else if(visible.some(r=>r.live))messages.push("Indisponible · "+missing);
    }
    el.textContent=messages.filter(Boolean).join(" · ");
    const rejected=failures.some(f=>f.reason==="401");
    $("feedKeys").hidden=local||!navigator.onLine||(!rejected&&failures.length>0&&!visible.some(r=>r.live))||(hasKey&&!rejected)||discoverKind==="anime";
    $("feedKeys").textContent=media.managed("tmdb")?media.linkText():rejected?"Modifier la clé":"Activer TMDB";
  }
  function visitHome(){
    liveHome.configure();
    liveHome.publish();
    if(discoverKind==="personal"){showPicks();taste.enrich();}
    else updatePicks();
    if(!profile.hidden.includes("headliner")||!$("discoverShelf").hidden)liveHome.refresh();
  }
  function providerLabel(r){
    if(r.key&&!r.live)return "Sélection intégrée";
    return ({tmdb:"TMDB",anilist:"AniList",rawg:"RAWG",openlibrary:"Open Library",googlebooks:"Google Books",youtube:"YouTube"})[r.source]||CAT_LABELS[r.category];
  }
  function currentPick(){return highlights[featureIndex]||highlights[0];}
  function featureAt(index){
    if(!highlights.length)return;
    featureIndex=(index+highlights.length)%highlights.length;
    const it=currentPick();
    const scene=$("scene"),img=new Image();
    img.alt="";img.dataset.key=it.key;
    img.decoding="async";img.fetchPriority="high";
    img.onerror=()=>{
      if(it.live&&it.banner&&img.src!==it.poster){img.src=it.poster;return;}
      if(img===scene.lastChild)scene.replaceChildren();
      else img.remove();
    };
    img.src=it.live?(it.banner||it.poster):assets[it.art];
    scene.append(img);
    while(scene.children.length>2)scene.firstChild.remove();
    $("heroOrigin").textContent=it.live?" · "+providerLabel(it):"";
    $("headliner").classList.toggle("liveHero",!!it.live);
    $("copy").innerHTML='<div class="slideCopy"><h1 class="'+(it.title.length>18?"long":"")+'">'+escapeHtml(it.title)+'</h1><div class="meta">'+meta(it)+'</div><p>'+escapeHtml(it.overview||it.genres.join(" · ")||"Découvre ce titre et ajoute-le à ta bibliothèque.")+'</p></div>';
    mark("#dots button",(_,i)=>i===featureIndex);
    updatePicks();
  }
  function updatePicks(){
    if(currentView==="stats")renderStats();
    if(currentView!=="home")return;
    const hasHero=!!currentPick()&&!!recommendations.known(currentPick());
    const b=$("heroAdd");
    if(b.dataset.saved!==String(hasHero)){
      b.dataset.saved=String(hasHero);
      b.innerHTML=hasHero?icons.check+" Dans ma liste":icons.plus+" Ajouter à ma liste";
    }
    all("#picks .quick").forEach(button=>{
      const r=pickMap.get(button.dataset.pick);
      if(!r)return;
      const has=!!recommendations.known(r);
      if(button.dataset.saved===String(has))return;
      button.dataset.saved=String(has);
      button.innerHTML=has?icons.check:icons.plus;
      button.classList.toggle("saved",has);
      button.title=(has?"Voir la fiche de ":"Ajouter à ma liste • ")+r.title;
      button.setAttribute("aria-label",button.title);
    });
  }
  function homePoster(r){
    const src=assets[r.localKey||r.key]||cover(r);
    if(!src)return '<span class="noposter">'+escapeHtml(r.title)+'</span>';
    return '<img src="'+escapeHtml(src)+'" alt="" loading="lazy" decoding="async" data-fallback-title="'+escapeHtml(r.title)+'" onerror="window.__imgFallback(this)">';
  }
  function showPicks(){
    const row=$("picks");
    const personal=discoverKind==="personal";
    const menu=personal?taste.menu([...suggestions,...highlights,...catalog]):null;
    if(menu)$("tasteNote").textContent=menu.note;
    const pool=personal?menu.result:suggestions.filter(r=>discoverKind==="all"||r.category===discoverKind);
    pickMap=new Map(pool.map(r=>[r.key,r]));
    const scroll=personal&&row.dataset.kind==="personal"?row.scrollLeft:0;
    row.dataset.kind=discoverKind;
    row.innerHTML=pool.map(r=>
      '<article class="card"><button class="pick" data-preview="'+r.key+'"><span class="poster-wrap">'+homePoster(r)+'</span><span class="card-body"><span class="title">'+escapeHtml(r.title)+'</span><span class="sub">'+escapeHtml([CAT_LABELS[r.category],r.year].filter(Boolean).join(" · "))+'</span>'+(r.reason?'<span class="whyPick">'+escapeHtml(r.reason)+'</span>':'')+'</span></button><button class="quick" data-pick="'+r.key+'"></button></article>'
    ).join("");
    row.scrollLeft=scroll;
    mark("#discoverTabs button",b=>b.dataset.kind===discoverKind);
    updatePicks();feedNotice();
    requestAnimationFrame(checkArrows);
  }
  function checkArrows(){
    const row=$("picks");
    $("back").disabled=row.scrollLeft<2;
    $("forward").disabled=row.scrollWidth-row.scrollLeft-row.clientWidth<2;
  }
  function preview(r){
    if(!r)return;
    const dup=r===currentPick()?recommendations.known(r):findDuplicate(r);
    if(dup){openDetail(dup.id);return;}
    $("preview").innerHTML='<div class="modal-poster">'+homePoster(r)+'</div><div class="modal-body"><button class="close-x" aria-label="Fermer" data-dismiss>×</button><h2>'+escapeHtml(r.title)+'</h2><div class="meta">'+meta(r)+'</div><p>'+escapeHtml(r.overview||"Résumé indisponible.")+'</p><div class="previewSource">'+providerLabel(r)+'</div><button class="btn btn-primary">'+icons.plus+' Ajouter à ma liste</button></div>';
    // La fiche garde son titre même si une actualisation se termine pendant la lecture.
    $("preview").querySelector(".btn").onclick=()=>addFromResult(r);
    tonight.attach($("preview").querySelector(".modal-body"),r);
    cinema.show($("preview"),r);
    showPopup("previewOverlay");
  }
  const pending=new Set();
  async function addFromResult(r){
    if(editSession){finishEditor(()=>addFromResult(r));return;}
    const key=itemMergeKey(r);
    if(pending.has(key))return;
    const dup=findDuplicate(r);
    if(dup){openDetail(dup.id);return;}
    pending.add(key);
    const start=activePopup;
    try{
      await saveResult(r,start);
    }finally{pending.delete(key);}
  }
  function resultRow(r,action,cb){
    const b=document.createElement("button");
    b.className="result-row";
    const sub=[CAT_LABELS[r.category],r.artist||r.author||r.extra?.artist||r.extra?.author,r.year,r.rating?"★ "+Number(r.rating).toFixed(1):""].filter(Boolean).join(" · ");
    b.innerHTML=(r.poster?'<img class="result-poster" src="'+escapeHtml(cover(r))+'" alt="" loading="lazy" decoding="async" data-fallback-class="result-poster" onerror="window.__imgFallback(this)">':'<span class="result-poster">'+icons[r.category]+'</span>')+'<span class="result-info"><span class="title">'+escapeHtml(r.title)+'</span><span class="meta">'+escapeHtml(sub)+'</span></span><span class="result-add">'+action+'</span>';
    b.onclick=cb;
    return b;
  }
  function searchProvider(cat,q,signal){
    const lookup={
      film:()=>searchTMDB(q,"movie",signal),serie:()=>searchTMDB(q,"tv",signal),
      anime:()=>searchAniList(q,signal),jeu:()=>searchRAWG(q,signal),
      musique:()=>searchYouTubeMusic(q,signal),livre:()=>searchLivre(q,signal)
    };
    return lookup[cat]();
  }
  const provider={film:["TMDB","tmdbKey"],serie:["TMDB","tmdbKey"],jeu:["RAWG","rawgKey"],musique:["YouTube","youtubeKey"],anime:["AniList"],livre:["Open Library et Google Books"]};
  function canSearch(){
    const key=provider[searchCategory][1];
    return !key || !!settings[key];
  }
  function resetResults(){
    clearTimeout(searchDebounce);searchToken++;
    $("resultsPanel").replaceChildren();
    $("resultsPanel").classList.remove("open");
    $("manualStart").hidden=false;
    $("hint").hidden=false;
    const source=provider[searchCategory][0];
    $("hint").innerHTML=canSearch()?"Recherche via "+source+" à partir de deux caractères.":'Recherche limitée à la sélection intégrée. <button id="openKeys">Configurer '+source+'</button> ou utiliser la saisie manuelle.';
    if(!canSearch() && !["film","serie"].includes(searchCategory)) $("hint").innerHTML='Pour chercher en ligne, <button id="openKeys">configurer '+source+'</button> ou utiliser la saisie manuelle.';
    if($("openKeys")){
      const shared=media.managed(provider[searchCategory][1]?.replace(/Key$/,""));
      if(shared)$("openKeys").textContent=media.linkText();
      $("openKeys").onclick=()=>openSettings(shared?2:1);
    }
    const q=$("searchInput").value.trim();
    if(q.length>=2)searchDebounce=setTimeout(()=>runSearch(q),canSearch()?350:30);
  }
  function openAdd(category,q=""){
    searchCategory=category || (currentView==="library" && libraryFilterCat!=="all"?libraryFilterCat:"film");
    mark("#searchCatTabs button",b=>b.dataset.cat===searchCategory);
    $("addOverlay").querySelector("h2").textContent=currentView==="library"&&listFilter!==null?"Ajouter à « "+listFilter+" »":"Ajouter un titre";
    $("searchInput").value=q;
    resetResults();
    showPopup("addOverlay","searchInput");
  }
  async function runSearch(query){
    const token=++searchToken;
    const panel=$("resultsPanel");
    const local=catalog.filter(r=>r.category===searchCategory && matches(r,query));
    panel.classList.add("open");
    const display=(results,msg)=>{
      if(token!==searchToken)return;
      panel.innerHTML="";
      const list=[...results,...local.filter(c=>!results.some(r=>itemMergeKey(r)===itemMergeKey(c)))];
      if(msg || !list.length){
        const p=document.createElement("div");p.className="result-empty";
        p.textContent=msg || "Aucun résultat. Tu peux ajouter ce titre manuellement.";
        panel.append(p);
      }
      list.forEach(r=>panel.append(resultRow(r,findDuplicate(r)?"Déjà ajouté":"Ajouter",()=>addFromResult(r))));
    };
    if(!canSearch()){display([]);return;}
    display([],"Recherche en cours…");
    try{
      display(await searchProvider(searchCategory,query,AbortSignal.timeout(14000)));
    }catch(error){
      if(token!==searchToken)return;
      display([],"Recherche indisponible. "+error.message);
      const retry=document.createElement("button");retry.className="btn";retry.textContent="Réessayer";
      retry.onclick=()=>runSearch(query);panel.prepend(retry);
    }
  }
  function preferences(n){
    const panes=all("#settingsOverlay .pref");
    if(activePopup===$("settingsOverlay")){
      if(!panes[n].hidden)return;
      if(!$("cloudPane").hidden)accounts.clear();
    }
    $("saveSettings").hidden=n===3||n===2||n===1&&site?.providers.length===3;
    mark("#prefs button",(_,i)=>i===n);
    panes.forEach((pane,i)=>pane.hidden=i!==n);
    if(n===2)accounts.open();
    panes[n].scrollTop=0;
  }
  function resetFilters(){clearFilters();renderLibrary();}
  function initUI(){
    all(".overlay").forEach(o=>{
      o.setAttribute("role","dialog");
      o.setAttribute("aria-modal","true");
      o.setAttribute("aria-label",({tonightOverlay:"Que regarder ce soir ?",dateOverlay:"Date de sortie",alertOverlay:"Sources et rappels",profileOverlay:"Mon profil",listOverlay:"Liste",archiveOverlay:"Gestion de la bibliothèque",reviewOverlay:"Aperçu de l’import",detailOverlay:"Suivi du titre",settingsOverlay:"Réglages",importOverlay:"Importer une sauvegarde",addOverlay:"Ajouter un titre",previewOverlay:"Découvrir un titre",findOverlay:"Rechercher"})[o.id]);
      o.onclick=e=>{if(e.target===o||e.target.closest("[data-dismiss]"))hidePopup();};
    });
    all(".close-x").forEach(b=>b.setAttribute("aria-label","Fermer"));
    all("#prefs button").forEach((b,i)=>b.onclick=()=>preferences(i));
    all(".view-tab").forEach(b=>b.onclick=()=>go(b.dataset.view));
    $("saveJson").onclick=exportData;
    libraryTools.init();
    $("findBtn").onclick=()=>{$("findInput").value="";universal.reset();showPopup("findOverlay","findInput");};
    let pendingFilter;
    $("localQ").oninput=()=>{cancelAnimationFrame(pendingFilter);pendingFilter=requestAnimationFrame(renderLibrary);};
    $("onlyFav").onclick=()=>{favOnly=!favOnly;if(!favOnly)smartFilter=false;renderLibrary();};
    $("manualStart").onclick=()=>{
      clearTimeout(searchDebounce);searchToken++;
      $("hint").hidden=$("manualStart").hidden=true;
      $("resultsPanel").classList.add("open");
      renderManualAddForm($("searchInput").value.trim());
    };
    $("searchInput").oninput=resetResults;
    $("addOverlay").addEventListener("keydown",e=>{
      if(e.key==="Enter"&&!e.isComposing && e.target.matches(".manual-add-form input")){
        e.preventDefault();$("manualSubmit").click();
      }
    });
    all("#searchCatTabs button").forEach(b=>b.onclick=()=>openAdd(b.dataset.cat,$("searchInput").value));
    for(const id of ["filterStatus","filterPlaylist","sortBy"]) $(id).onchange=()=>{if(id==="filterStatus"&&$("filterStatus").value==="all")smartFilter=false;renderLibrary();};
    for(const [id,title] of Object.entries({filterStatus:"Filtrer par statut",filterPlaylist:"Playlist",sortBy:"Trier par",bulkStatusSelect:"Changer le statut"}))$(id).setAttribute("aria-label",title);
    all("#libraryCatTabs button").forEach(b=>{
      b.insertAdjacentHTML("afterbegin",icons[b.dataset.cat]);
      b.onclick=()=>{libraryFilterCat=b.dataset.cat;renderLibrary();b.scrollIntoView({block:"nearest",inline:"nearest"});};
    });
    const select=$("category40");
    for(const b of all("#libraryCatTabs button"))select.add(new Option(b.textContent.trim(),b.dataset.cat));
    select.onchange=()=>$("libraryCatTabs").querySelector('[data-cat="'+select.value+'"]').click();
    $("types").innerHTML=ALL_CATEGORIES.map(c=>'<button data-add="'+c+'">'+icons[c]+document.querySelector('#libraryCatTabs [data-cat="'+c+'"]').textContent+icons.plus+'</button>').join("");
    document.addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b)return;
      const d=b.dataset;
      if("add" in d)openAdd(d.add);
      if("go" in d)go(d.go);
      if("import" in d)$("importFile").click();
      if("reset" in d)resetFilters();
      if(d.pick&&pickMap.has(d.pick))addFromResult(pickMap.get(d.pick));
      if(d.preview)preview(pickMap.get(d.preview));
      if(d.kind){discoverKind=d.kind;showPicks();if(d.kind==="personal")taste.enrich();}
    });
    $("refreshHome").onclick=()=>{taste.reset();liveHome.refresh(true);if(discoverKind==="personal"){showPicks();taste.enrich();}};
    $("tasteMore").onclick=()=>{$("picks").scrollLeft=0;taste.shuffle();};
    $("feedKeys").onclick=()=>openSettings(media.managed("tmdb")?2:1);
    const resumeHome=()=>{if(currentView==="home"&&!document.hidden)visitHome();};
    window.addEventListener("online",resumeHome);
    window.addEventListener("offline",()=>liveHome.publish());
    document.addEventListener("visibilitychange",resumeHome);
    setInterval(resumeHome,30*60*1000);
    $("prev").onclick=()=>featureAt(featureIndex-1);
    $("next").onclick=()=>featureAt(featureIndex+1);
    $("heroAdd").onclick=()=>{
      const saved=recommendations.known(currentPick());
      if(saved)openDetail(saved.id);else addFromResult(currentPick());
    };
    $("heroDetails").onclick=()=>preview(currentPick());
    const hero=document.querySelector(".hero");
    let start;
    hero.addEventListener("touchstart",e=>start=e.touches[0],{passive:true});
    hero.addEventListener("touchend",e=>{
      if(!start)return;
      const end=e.changedTouches[0],dx=start.clientX-end.clientX;
      if(Math.abs(dx)>50 && Math.abs(dx)>Math.abs(start.clientY-end.clientY)*1.5)featureAt(featureIndex+Math.sign(dx));
      start=null;
    });
    const row=$("picks");
    row.onscroll=checkArrows;
    window.addEventListener("resize",checkArrows);
    $("back").onclick=()=>row.scrollBy({left:-row.clientWidth});
    $("forward").onclick=()=>row.scrollBy({left:row.clientWidth});
    document.addEventListener("keydown",e=>{
      // Le navigateur gère Échap et Tab dans le menu avant la fenêtre qui le contient.
      const menu=e.target.closest("select");
      if(menu && CSS.supports("selector(select:open)") && menu.matches(":open"))return;
      if(document.querySelector("dialog[open]"))return;
      if(e.key==="Escape"){
        if(activePopup)hidePopup();else if(selectionMode)toggleSelectionMode(true);
        return;
      }
      if(!activePopup && (e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();$("findBtn").click();}
      if(activePopup && e.key==="Tab"){
        const controls=[...activePopup.querySelectorAll("button,input,textarea,select,a,[tabindex='0']")].filter(n=>n.getClientRects().length&&!n.disabled);
        const first=controls[0],last=controls.at(-1);
        if(first && e.shiftKey && document.activeElement===first){e.preventDefault();last.focus();}
        else if(last && !e.shiftKey && document.activeElement===last){e.preventDefault();first.focus();}
      }
      if(e.target.matches(".card,.similar-item") && ["Enter"," "].includes(e.key)){e.preventDefault();e.target.click();}
    });
    initExtras();tonight.init();agenda.init();liveHome.configure();
    go(location.hash==="#calendar"?"calendar":profile.start==="auto"?(items.length?"library":"home"):profile.start,false);
  }

  // Formulaire d'ajout manuel : aucune base (Open Library, Google Books, TMDB...)
  // ne référence tout, en particulier les livres auto-édités ou à faible tirage.
  // Ce formulaire couvre les champs pertinents selon la catégorie en cours.
  function renderManualAddForm(query){
    const panel = document.getElementById("resultsPanel");
    const isBook = searchCategory === "livre";
    panel.innerHTML = `
      <div class="manual-add-form">
        <div style="font-size:11.5px; color:var(--text-faint); margin-bottom:10px;">Seul le titre est obligatoire.</div>
        <div class="field">
          <label>Titre *</label>
          <input type="text" id="manualTitle" value="${escapeHtml(query||"")}">
        </div>
        <div class="field-row">
          ${isBook ? `<div class="field"><label>Auteur</label><input type="text" id="manualAuthor"></div>` : ""}
          <div class="field"><label>Année</label><input type="text" id="manualYear" maxlength="4" inputmode="numeric" placeholder="ex. 2024"></div>
          ${isBook ? `<div class="field"><label>Pages</label><input type="number" id="manualPages" min="0" placeholder="ex : 252"></div>` : ""}
        </div>
        <div class="field">
          <label>Image de couverture (lien direct vers l'image, optionnel)</label>
          <input type="text" id="manualPoster" placeholder="https://….jpg">
          <div style="font-size:10.5px; color:var(--text-faint); margin-top:5px; line-height:1.4;">
            Un lien de page produit (ex : amazon.fr/dp/…) ne fonctionnera pas. Sur Amazon : clic droit sur l'image du livre → « Copier l'adresse de l'image ».
          </div>
          <div id="manualPosterPreviewWrap" style="display:none; margin-top:8px;">
            <img id="manualPosterPreview" style="width:56px; height:84px; object-fit:cover; border-radius:6px; border:1px solid var(--line); vertical-align:middle;">
            <span id="manualPosterPreviewMsg" style="font-size:11.5px; color:var(--text-faint); margin-left:8px;"></span>
          </div>
        </div>
        <div style="display:flex; gap:8px; margin-top:14px;">
          <button class="btn" id="manualCancel" style="flex:1;">Annuler</button>
          <button class="btn btn-primary" id="manualSubmit" style="flex:1;">Ajouter</button>
        </div>
      </div>
    `;
    // Aperçu en direct : on vérifie que le lien pointe bien vers une image
    // avant l'ajout, pour éviter la surprise d'une fiche sans couverture.
    let posterPreviewTimer = null;
    document.getElementById("manualPoster").addEventListener("input", (e)=>{
      clearTimeout(posterPreviewTimer);
      const url = e.target.value.trim();
      const wrap = document.getElementById("manualPosterPreviewWrap");
      const img = document.getElementById("manualPosterPreview");
      const msg = document.getElementById("manualPosterPreviewMsg");
      if(!url){ wrap.style.display = "none"; return; }
      posterPreviewTimer = setTimeout(()=>{
        wrap.style.display = "block";
        msg.textContent = "Vérification…";
        img.style.visibility = "hidden";
        const tester = new Image();
        tester.onload = ()=>{ img.src = url; img.style.visibility = "visible"; msg.textContent = "Image trouvée ✓"; };
        tester.onerror = ()=>{ img.style.visibility = "hidden"; msg.textContent = "⚠ Ce lien ne pointe pas vers une image valide (pas une page produit)."; };
        tester.src = url;
      }, 400);
    });
    document.getElementById("manualCancel").addEventListener("click", (e)=>{
      e.stopPropagation(); // runSearch() remplace aussi le DOM immédiatement : même précaution
      resetResults();
    });
    all(".manual-add-form .field").forEach(linkLabel);
    document.getElementById("manualTitle").focus();
    document.getElementById("manualSubmit").addEventListener("click", async (e)=>{
      e.stopPropagation();
      const btn = e.currentTarget;
      const title = document.getElementById("manualTitle").value.trim();
      if(!title){ toast("Le titre est obligatoire");
    document.getElementById("manualTitle").focus(); return; }
      const poster = document.getElementById("manualPoster").value.trim() || null;
      const year = document.getElementById("manualYear").value.trim();
      const item = {
        category: searchCategory, source: "manual", externalId: "manual-" + Date.now(),
        title, year, poster, overview: "", extRating: null, genres: [],
        runtime: null, totalSeasons: null, totalEpisodes: null, seasonsData: [],
        playtimeHint: null, artist: "", album: "", durationMs: null, videoId: null,
        author: isBook ? document.getElementById("manualAuthor").value.trim() : "",
        totalPages: isBook ? (parseInt(document.getElementById("manualPages").value) || null) : null,
        currentPage: 0
      };
      btn.disabled = true;
      const originalLabel = btn.textContent;
      btn.textContent = "Ajout…";
      try{
        if(await commitNewItem(item)===false){btn.disabled=false;btn.textContent=originalLabel;}
      }catch(err){
        console.error("Ajout manuel :", err);
        toast("Erreur lors de l'ajout : " + (err && err.message ? err.message : "cause inconnue"));
        btn.disabled = false;
        btn.textContent = originalLabel;
      }
    });
  }

  function findDuplicate(r){
    return items.find(it => it.category === r.category && it.source === r.source && String(it.externalId) === String(r.externalId));
  }

  // Finalise et enregistre un nouvel item (recherche automatique ou ajout manuel) :
  // ajoute les champs de suivi communs, sauvegarde en base et rafraîchit l'UI.
  async function commitNewItem(item,start=activePopup){
    Object.assign(item, {
      status: "a_voir", userRating: 0, notes: "", episodesWatched: 0, hoursPlayed: 0,
      percentComplete: 0, ranking: null, favorite: false, playlists: "",
      dateAdded: new Date().toISOString()
    });
    const similar=items.find(r=>libraryTools.same(r,item));
    if(similar && !confirm("« "+similar.title+" » figure déjà dans ta bibliothèque. Ajouter quand même une seconde fiche ?"))return false;
    if(currentView==="library" && listFilter!==null)item.lists=[listFilter];
    if(items.some(r=>mwIdentity(r)===mwIdentity(item))){
      item.syncId="new:"+(crypto.randomUUID?.()||Date.now()+"-"+Math.random());
    }
    const [saved]=await write({put:[item],guard:rows=>{
      if(item.externalId!=null && rows.some(r=>itemMergeKey(r)===itemMergeKey(item)))throw new Error("Titre déjà ajouté.");
    }});
    item.id=saved.id;
    if(start===activePopup && start?.id!=="detailOverlay"){
      hidePopup();
      if(start?.id==="addOverlay"){
        const keepList=currentView==="library"?listFilter:null;clearFilters();listFilter=keepList;
        if(categoryVisibility[item.category]===false && localStorage.getItem(ownKey("hideTabs"))!=="1")libraryFilterCat=item.category;
        experience35.first();go("library");
      }
    }
    toast(`« ${item.title} » ajouté à ta bibliothèque`,{actionLabel:"Voir",duration:3500,onAction:()=>openDetail(item.id)});
    renderLibrary();
  }

  async function saveResult(r,start){
    let details = {};
    if(r.source==="tmdb"){
      details=await fetchTMDBDetails(r.externalId,r.category==="film"?"movie":"tv");
    }else if(r.source==="openlibrary"){
      details=await fetchOpenLibraryDetails(r.externalId);
    }
    if(findDuplicate(r))return;
    if(r.seasons && !details.seasonsList?.length){
      details.seasonsList=r.seasons.map((total,i)=>({season:i+1,name:"Saison "+(i+1),total}));
      details.totalEpisodes=r.seasons.reduce((a,b)=>a+b,0);
      details.totalSeasons=r.seasons.length;
    }
    const item = {
      category: r.category,
      source: r.source,
      externalId: r.externalId,
      title: r.title,
      year: r.year || "",
      poster: r.poster,
      overview: details.overview || r.overview,
      extRating: r.rating,
      genres: details.genres && details.genres.length ? details.genres : r.genres,
      runtime: details.runtime || r.runtime || null,
      totalSeasons: details.totalSeasons || null,
      totalEpisodes: details.totalEpisodes || (r.extra && r.extra.totalEpisodes) || null,
      seasonsData: (details.seasonsList && details.seasonsList.length)
        ? details.seasonsList.map(s => ({ season: s.season, name: s.name, total: s.total, watched: 0 }))
        : [],
      playtimeHint: (r.extra && r.extra.playtimeHint) || null,
      artist: (r.extra && r.extra.artist) || "",
      album: (r.extra && r.extra.album) || "",
      durationMs: (r.extra && r.extra.durationMs) || null,
      videoId: (r.extra && r.extra.videoId) || null,
      author: (r.extra && r.extra.author) || "",
      totalPages: (r.extra && r.extra.totalPages) || null,
      currentPage: 0
    };
    try{
      await commitNewItem(item,start);
    }catch(err){
      console.error("Ajout depuis résultat de recherche :", err);
      toast("Erreur lors de l'ajout : " + (err && err.message ? err.message : "cause inconnue"));
    }
  }

  function escapeHtml(s){
    return String(s||"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }

  // Met à jour l'apparence d'un bouton favori (cœur) sans jamais reconstruire la carte/fiche parente.
  function updateFavButtonUI(btn, isFav){
    if(!btn) return;
    btn.classList.toggle("on", isFav);
    btn.title = isFav ? "Retirer des favoris" : "Ajouter aux favoris";
    btn.style.color = isFav ? "#ff453a" : "";
    const svg = btn.querySelector("svg");
    if(svg) svg.setAttribute("fill", isFav ? "currentColor" : "none");
    btn.classList.remove("fav-pop");
    requestAnimationFrame(()=> btn.classList.add("fav-pop"));
  }

  // Permet de faire défiler horizontalement une rangée avec la molette verticale classique
  // (comportement natif sur trackpad, mais pas avec une souris standard sans cela).
  function enableWheelHorizontalScroll(el){
    if(!el || el.dataset.wheelEnabled) return;
    el.dataset.wheelEnabled = "1";
    el.addEventListener("wheel", (e)=>{
      if(el.scrollWidth <= el.clientWidth) return;
      if(Math.abs(e.deltaY) > Math.abs(e.deltaX) && (e.deltaY<0?el.scrollLeft>0:el.scrollLeft+el.clientWidth<el.scrollWidth-1)){
        el.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }, { passive: false });
  }

  window.__imgFallback = function(img){
    const div = document.createElement("div");
    div.className = img.dataset.fallbackClass || "noposter";
    div.textContent = img.dataset.fallbackClass==="resume-poster"?"":(img.dataset.fallbackTitle || "");
    if(!navigator.onLine){
      div.dataset.coverRetry="";
      div.retryImage=()=>{const copy=img.cloneNode();copy.src=img.src;return copy;};
    }
    img.replaceWith(div);
  };

  /* ===================== Rendering: library ===================== */
  let filtered40=null;
  function getFiltered(){
    const cat = libraryFilterCat;
    const status = document.getElementById("filterStatus").value;
    const sortBy = document.getElementById("sortBy").value;
    const playlist = document.getElementById("filterPlaylist").value;
    const allowed=libraryTools.apply(),q=$("localQ").value;
    const key=JSON.stringify([q,cat,status,sortBy,playlist,listFilter,favOnly,smartFilter,categoryVisibility,...["genre31","source31","minYear31","maxYear31","score31","state31"].map(id=>$(id).value)]);
    if(filtered40?.rows===items&&filtered40.key===key)return filtered40.result;
    let list = items.filter(it=>{
      if(!allowed(it))return false;
      if(listFilter!==null&&!inList(it,listFilter))return false;
      if((favOnly && !it.favorite) || (q && !matches(it,q))) return false;
      if(cat !== "all" && it.category !== cat) return false;
      if(cat === "all" && listFilter===null && !smartFilter && categoryVisibility[it.category] === false) return false;
      if(status !== "all" && it.status !== status) return false;
      if(cat === "musique" && playlist !== "all"){
        const tags = (it.playlists||"").split(",").map(t=>t.trim()).filter(Boolean);
        if(!tags.includes(playlist)) return false;
      }
      return true;
    });
    list.sort((a,b)=>{
      switch(sortBy){
        case "recent": return libraryTools.record(b).modified-libraryTools.record(a).modified;
        case "runtime_asc": return (Number(a.runtime)||Infinity)-(Number(b.runtime)||Infinity);
        case "rating_public": return (Number(b.extRating)||0)-(Number(a.extRating)||0);
        case "progress_desc": return (b.status==="termine"?100:progressPercent(b))-(a.status==="termine"?100:progressPercent(a));
        case "year_asc": return (libraryTools.record(a).year||Infinity)-(libraryTools.record(b).year||Infinity);
        case "added_asc": return libraryTools.record(a).added-libraryTools.record(b).added;
        case "alpha": return a.title.localeCompare(b.title);
        case "rating_desc": return (b.userRating||0) - (a.userRating||0);
        case "year_desc": return (parseInt(b.year)||0) - (parseInt(a.year)||0);
        case "rank_asc": {
          const ra = a.ranking == null ? Infinity : a.ranking;
          const rb = b.ranking == null ? Infinity : b.ranking;
          return ra - rb;
        }
        case "artist_alpha": return (a.artist||"").localeCompare(b.artist||"") || a.title.localeCompare(b.title);
        case "favorites_first": {
          const fa = a.favorite ? 0 : 1, fb = b.favorite ? 0 : 1;
          return fa - fb || libraryTools.record(b).added-libraryTools.record(a).added;
        }
        default: return libraryTools.record(b).added-libraryTools.record(a).added;
      }
    });
    filtered40={rows:items,key,result:list};
    return list;
  }

  function progressPercent(it){
    if(it.category === "jeu") return it.percentComplete||0;
    if(it.category === "livre") return it.totalPages ? Math.min(100, Math.round((it.currentPage||0)/it.totalPages*100)) : 0;
    if(it.totalEpisodes) return Math.min(100, Math.round((it.episodesWatched||0)/it.totalEpisodes*100));
    return 0;
  }

  function progressLabel(it){
    if(it.category === "jeu") return it.percentComplete ? `${it.percentComplete}%` : "";
    if(it.category === "livre") return it.totalPages ? `P. ${it.currentPage||0}/${it.totalPages}` : (it.currentPage ? `P. ${it.currentPage}` : "");
    if((it.category === "serie" || it.category === "anime") && it.totalEpisodes){
      return `Ép. ${it.episodesWatched||0}/${it.totalEpisodes}`;
    }
    if(it.category === "serie" || it.category === "anime") return it.episodesWatched ? `Ép. ${it.episodesWatched}` : "";
    return "";
  }

  function updatePlaylistFilter(){
    const playlistSel = document.getElementById("filterPlaylist");
    const newBtn = document.getElementById("newPlaylistBtn");
    if(libraryFilterCat !== "musique"){
      playlistSel.style.display="none";
      newBtn.style.display = "none";
      return;
    }
    newBtn.style.display = "flex";
    const current = playlistSel.value;
    playlistSel.length=1;
    playlistSel.selectedIndex=0;
    for(const name of playlistNames)playlistSel.add(new Option(name,name));
    if(playlistNames.includes(current)) playlistSel.value = current;
    playlistSel.style.display=playlistNames.length?"block":"none";
  }

  function checkBackupReminder(){
    const banner = document.getElementById("backupReminder");
    if(!items.length){ banner.style.display = "none"; return; }
    if(cloudEndpoint()){ banner.style.display = "none"; return; } // la synchro cloud fait déjà office de sauvegarde continue
    const today = new Date().toISOString().slice(0,10);
    if(localStorage.getItem(ownKey("reminder_dismissed")) === today){ banner.style.display = "none"; return; }

    const THRESHOLD_DAYS = 7;
    const lastExport = localStorage.getItem(ownKey("last_export"));
    let daysSince, neverExported = !lastExport;
    if(lastExport){
      daysSince = Math.floor((Date.now() - new Date(lastExport).getTime()) / 86400000);
    } else {
      const oldest = items.reduce((min,it)=> new Date(it.dateAdded) < new Date(min) ? it.dateAdded : min, items[0].dateAdded);
      daysSince = Math.floor((Date.now() - new Date(oldest).getTime()) / 86400000);
    }
    if(daysSince >= THRESHOLD_DAYS){
      document.getElementById("backupReminderText").textContent = neverExported
        ? `Tu n'as encore jamais exporté ta bibliothèque (créée il y a ${daysSince} jours). Pense à faire une sauvegarde.`
        : `Dernière sauvegarde il y a ${daysSince} jours. Pense à exporter ta bibliothèque.`;
      banner.style.display = "flex";
    } else {
      banner.style.display = "none";
    }
  }

  function renderResumeSection(){
    $("recover").hidden=items.length>0;
    follow.render();
  }
  function reconcileCards(parent,rows,make){
    const old=new Map([...parent.children].map(c=>[c._row.id,c]));
    const initial=!old.size?document.createDocumentFragment():null;
    const wanted=new Set(rows.map(it=>it.id));
    for(const [id,c] of old)if(!wanted.has(id))c.remove();
    let cursor=parent.firstChild;
    for(const it of rows){
      let card=old.get(it.id);
      const state=selectionMode?(selectedIds.has(it.id)?2:1):0;
      if(!card||card._row!==it||card._state!==state){
        const fresh=make(it);
        fresh._row=it;
        fresh._state=state;
        if(card){
          if(cursor===card)cursor=fresh;
          const focus=card.contains(document.activeElement)?document.activeElement:null;
          card.replaceWith(fresh);
          if(focus)(fresh.querySelector(focus.matches(".fav-btn")?".fav-btn":focus.matches(".advance")?".advance":".card")||fresh).focus({preventScroll:true});
        }
        card=fresh;
      }
      if(initial)initial.append(card);
      else{
        if(card!==cursor)parent.insertBefore(card,cursor);
        cursor=card.nextSibling;
      }
    }
    if(initial)parent.append(initial);
  }

  function renderLibrary(){
    if(currentView==="calendar")agenda.show();
    showListBar();
    updatePlaylistFilter();
    checkBackupReminder();
    renderResumeSection();
    const grid = document.getElementById("grid");
    const list = getFiltered();
    $("countPill").textContent=list.length+" titre"+(list.length===1?"":"s")+(list.length!==items.length?" sur "+items.length:"");
    mark("#libraryCatTabs button",b=>b.dataset.cat===libraryFilterCat);
    $("category40").value=libraryFilterCat;
    for(const opt of $("category40").options)opt.hidden=$("libraryCatTabs").querySelector('[data-cat="'+opt.value+'"]').hidden;
    $("onlyFav").setAttribute("aria-pressed",favOnly);
    $("emptyState").style.display=list.length?"none":"block";
    if(!list.length){
      $("emptyState").innerHTML=items.length?
        icons.search+'<div class="display">Aucun titre trouvé</div><button class="btn" data-reset>Réinitialiser les filtres</button>':
        icons.library+'<div class="display">Ta bibliothèque est vide</div><p>Ajoute un premier titre ou importe une sauvegarde JSON.</p><div class="pair"><button data-add class="btn btn-primary">'+icons.plus+' Ajouter un titre</button><button class="btn" data-import>'+icons.upload+' Importer</button></div>';
    }
    if(currentView==="home")liveHome.publish();
    if(currentView==="home"&&discoverKind==="personal"){showPicks();taste.enrich();}
    else updatePicks();
    const selection=JSON.stringify([libraryFilterCat,listFilter,favOnly,...["localQ","filterStatus","filterPlaylist","sortBy","source31","minYear31","maxYear31","genre31","state31","score31"].map(k=>$(k).value)]);
    const visible=experience35.limit(list,selection);
    reconcileCards(grid,visible,it=>{
      const card = document.createElement("div");
      card.className = "card";
      card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label",it.title);
      const pct = progressPercent(it);
      const isSelected = selectedIds.has(it.id);
      if(selectionMode)card.setAttribute("aria-pressed",isSelected);
      card.innerHTML = `
        <div class="poster-wrap">
          ${it.poster ? `<img src="${escapeHtml(cover(it))}" alt="" loading="lazy" decoding="async" data-fallback-title="${escapeHtml(it.title)}" onerror="window.__imgFallback(this)">` : `<div class="noposter">${escapeHtml(it.title)}</div>`}
          ${selectionMode
            ? `<div class="select-check ${isSelected?"checked":""}">${isSelected?"✓":""}</div>`
            : `<button class="fav-btn ${it.favorite?"on":""}" data-fav-id="${it.id}" title="${it.favorite?"Retirer des favoris":"Ajouter aux favoris"}">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="${it.favorite?"currentColor":"none"}" stroke="currentColor" stroke-width="2"><path d="M12 21s-6.7-4.35-9.3-8.1C1 10.1 1.7 6.6 4.6 5.1c2.3-1.2 5-.4 6.4 1.6l1 1.4 1-1.4c1.4-2 4.1-2.8 6.4-1.6 2.9 1.5 3.6 5 1.9 7.8C18.7 16.65 12 21 12 21z"/></svg>
              </button>`}
          <div class="status-badge" style="--status:${STATUS_COLORS[it.status]}">${it.status==='a_voir'?({musique:'À écouter',jeu:'À jouer',livre:'À lire'}[it.category]||'À voir'):STATUS_LABELS[it.status]}</div>
        </div>
        <div class="card-body">
          <div class="title">${escapeHtml(it.title)}</div>
          <div class="sub"><span>${(it.category === "musique" || it.category === "livre") ? escapeHtml((it.category==="livre"?it.author:it.artist)||"") : (CAT_LABELS[it.category] + (it.year ? " · "+escapeHtml(it.year) : ""))}</span><span>${it.ranking ? "#"+it.ranking : (it.userRating ? "★ "+it.userRating : "")}</span></div>
          ${progressLabel(it)?`<div class="progressText">${escapeHtml(progressLabel(it))}</div>`:""}
          ${pct > 0 ? `<div class="progress-bar"><div style="width:${pct}%"></div></div>` : ""}
        </div>
      `;
      if(selectionMode){
        card.addEventListener("click", ()=>{
          if(selectedIds.has(it.id)) selectedIds.delete(it.id); else selectedIds.add(it.id);
          renderLibrary();
          updateBulkBar();
        });
      } else {
        card.addEventListener("click", ()=> openDetail(it.id));
        card.querySelector(".fav-btn").setAttribute("aria-pressed",!!it.favorite);
        card.querySelector(".fav-btn").addEventListener("click", async (e)=>{
          e.stopPropagation();
          const btn = e.currentTarget; // capturé AVANT le await, pour la même raison
          const focused=btn===document.activeElement;
          btn.disabled=true;
          try{
            const [updated]=await write({put:[{...it,favorite:!it.favorite}],guard:rows=>{if(!rows.includes(it))throw Error("Fiche déjà modifiée.");}});
            toast(updated.favorite?"Ajouté aux favoris":"Retiré des favoris",{actionLabel:"Annuler",onAction:async()=>{
              try{await write({put:[it],guard:rows=>{if(!rows.includes(updated))throw Error("Fiche déjà modifiée.");}});renderLibrary();}
              catch(e){report(e);}
            }});
            updateFavButtonUI(btn,updated.favorite);
            renderLibrary();
            if(focused)refocus40(it.id,".fav-btn");
            return;
          }catch(err){report(err);btn.disabled=false;}
          if(favOnly || document.getElementById("sortBy").value === "favorites_first"){
            renderLibrary();
          }
        });
      }
      connectQuick(card,it);
      return card;
    });
  }

  function toggleSelectionMode(forceOff){
    selectionMode = forceOff ? false : !selectionMode;
    if(!selectionMode)selectedIds.clear();
    else $("toast").classList.remove("show");
    document.getElementById("selectModeBtn").classList.toggle("active-tool", selectionMode);
    renderLibrary();
    updateBulkBar();
  }

  function updateBulkBar(){
    bulkLists();$("bulkLists").disabled=!selectedIds.size;
    const bar = document.getElementById("bulkBar");
    if(selectionMode){
      bar.style.display = "flex";
      $("bulkDeleteBtn").disabled=$("bulkStatusSelect").disabled=!selectedIds.size;
      document.getElementById("bulkCount").textContent = `${selectedIds.size} sélectionné${selectedIds.size>1?"s":""}`;
    } else {
      bar.style.display = "none";
    }
  }

  /* ===================== Detail modal ===================== */
  function openDetail(id){
    if(editSession){finishEditor(()=>openDetail(id));return;}
    const it = structuredClone(items.find(i=>i.id === id));
    if(!it) return;
    const modal = document.getElementById("detailModal");
    const origin35=experience35.origin(it);

    const showEpisodes = it.category === "serie" || it.category === "anime";
    const showGame = it.category === "jeu";
    const showMusic = it.category === "musique";
    const showBook = it.category === "livre";
    const hasSeasons = it.category === "serie" && Array.isArray(it.seasonsData) && it.seasonsData.length > 0;

    function fmtDuration(ms){
      if(!ms) return "";
      const totalSec = Math.round(ms/1000);
      const m = Math.floor(totalSec/60), s = totalSec%60;
      return `${m}:${s.toString().padStart(2,"0")}`;
    }

    modal.innerHTML = `
      <div class="modal-poster">${it.poster ? `<img src="${escapeHtml(cover(it))}" alt="" data-fallback-title="${escapeHtml(it.title)}" onerror="window.__imgFallback(this)">` : icons[it.category]}</div>
      <div class="modal-body">
        <div class="modal-top">
          <div>
            <div class="modal-title">${escapeHtml(it.title)}</div>
            <div class="modal-meta">${
              showMusic
                ? `${escapeHtml(it.artist||"")}${it.album?" · "+escapeHtml(it.album):""}${it.durationMs?" · "+fmtDuration(it.durationMs):""}${it.year?" · "+escapeHtml(it.year):""}`
                : showBook
                ? `${escapeHtml(it.author||"Auteur inconnu")}${it.year?" · "+escapeHtml(it.year):""}${it.genres&&it.genres.length? " · "+escapeHtml(it.genres.slice(0,3).join(", ")):""}`
                : `${CAT_LABELS[it.category]} ${it.year?"· "+escapeHtml(it.year):""} ${it.extRating?"· note publique "+Number(it.extRating).toFixed(1):""} ${it.genres&&it.genres.length? "· "+escapeHtml(it.genres.slice(0,3).join(", ")):""}`
            }</div>
            <button type="button" id="planRelease">+ Ajouter une date</button>
            <div id="nextEpisodeInfo" style="display:none; font-size:12.5px; color:var(--accent); margin-top:5px; font-weight:590;"></div>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
            <button class="icon-btn ${it.favorite?"on":""}" id="modalFavBtn" title="${it.favorite?"Retirer des favoris":"Ajouter aux favoris"}" style="${it.favorite?"color:#ff453a;":""}">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="${it.favorite?"currentColor":"none"}" stroke="currentColor" stroke-width="2"><path d="M12 21s-6.7-4.35-9.3-8.1C1 10.1 1.7 6.6 4.6 5.1c2.3-1.2 5-.4 6.4 1.6l1 1.4 1-1.4c1.4-2 4.1-2.8 6.4-1.6 2.9 1.5 3.6 5 1.9 7.8C18.7 16.65 12 21 12 21z"/></svg>
            </button>
            <button class="close-x" id="closeDetail">×</button>
          </div>
        </div>
        ${["film","serie","anime"].includes(it.category)?`<div class="field nightDuration"><label for="itemMinutes">${it.category==="film"||it.category==="anime"&&Number(it.totalEpisodes)===1?"Durée (min)":"Durée d’un épisode (min)"}</label><input id="itemMinutes" type="number" inputmode="numeric" min="1" max="1440" step="1" placeholder="Inconnue" value="${Number(it.runtime)>0?Number(it.runtime):""}"></div>`:""}
        <details id="identity"><summary>Modifier le titre et la couverture</summary>
          <div class="field"><label for="customTitle">Titre</label><input type="text" id="customTitle" required></div>
          <div class="field"><label for="posterUrl">Lien direct de l’image</label><input type="url" id="posterUrl" placeholder="https://…" autocomplete="off"></div>
          <div class="field"><label for="posterFile">Ou choisir une image sur cet appareil</label><input type="file" id="posterFile" accept="image/png,image/jpeg,image/gif,image/webp,image/avif"></div>
          <button class="btn" id="resetPoster">Couverture d’origine</button>
        </details>
        ${it.overview ? `<div class="overview">${escapeHtml(it.overview)}</div>` : ""}
        ${showMusic && it.videoId ? `<a href="https://www.youtube.com/watch?v=${encodeURIComponent(it.videoId)}" target="_blank" rel="noopener" style="display:inline-block; font-size:12.5px; color:var(--accent); text-decoration:none; margin-top:-6px; margin-bottom:14px;">▶ Voir sur YouTube</a>` : ""}
        <div id="similarSection">
          <label style="display:block; font-size:11.5px; color:var(--text-faint); margin-bottom:8px;">Suggestions similaires</label>
          <div class="similar-row" id="similarRow"></div>
        </div>

        <div class="field">
          <label>Statut</label>
          <div class="status-pills" id="statusPills">
            ${Object.keys(STATUS_LABELS).filter(k=>showEpisodes||k!=="a_jour").map(s=>`<button class="status-pill ${it.status===s?"active":""}" data-status="${s}" style="${it.status===s?`background:${STATUS_COLORS[s]}`:""}">${STATUS_LABELS[s]}</button>`).join("")}
          </div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Ma note</label>
            <select id="ratingSelect" style="width:100%;">
              <option value="0" ${(!it.userRating || it.userRating===0)?"selected":""}>Non noté</option>
              ${Array.from({length:20}, (_,i)=>(i+1)*0.5).map(v=>`<option value="${v}" ${it.userRating===v?"selected":""}>${v}</option>`).join("")}
            </select>
          </div>
          ${(showEpisodes && !hasSeasons) ? `
          <div class="field">
            <label>Épisodes vus${it.totalEpisodes?` / ${it.totalEpisodes}`:""}</label>
            <input type="number" id="epWatched" min="0" ${it.totalEpisodes?`max="${it.totalEpisodes}"`:""} value="${it.episodesWatched||0}">
          </div>` : ""}
          ${showGame ? `
          <div class="field">
            <label>Progression (%)</label>
            <input type="number" id="pctComplete" min="0" max="100" value="${it.percentComplete||0}">
          </div>
          <div class="field">
            <label>Heures jouées</label>
            <input type="number" id="hoursPlayed" min="0" step="any" value="${it.hoursPlayed||0}">
          </div>` : ""}
          ${showMusic ? `
          <div class="field">
            <label>Mon classement (top)</label>
            <input type="number" id="rankInput" min="1" step="1" placeholder="ex : 1" value="${it.ranking||""}">
          </div>` : ""}
          ${showBook ? `
          <div class="field">
            <label>Page actuelle${it.totalPages?` / ${it.totalPages}`:""}</label>
            <input type="number" id="pageInput" min="0" ${it.totalPages?`max="${it.totalPages}"`:""} value="${it.currentPage||0}">
          </div>
          <div class="field">
            <label>Pages au total</label>
            <input type="number" id="totalPagesInput" min="0" step="1" placeholder="ex : 320" value="${it.totalPages||""}">
          </div>` : ""}
        </div>

        ${hasSeasons ? `
        <div class="field">
          <label>Progression par saison</label>
          <div id="seasonsList" style="display:flex; flex-direction:column; gap:8px;">
            ${it.seasonsData.map((s,idx)=>`
              <div class="season-row" data-idx="${idx}">
                <span class="season-name">${escapeHtml(s.name)}</span>
                <input type="number" class="season-watched-input" aria-label="Épisodes vus • ${escapeHtml(s.name)}" data-idx="${idx}" min="0" max="${s.total}" value="${s.watched||0}">
                <span class="season-total">/ ${s.total}</span>
                <button type="button" class="season-mark-done" data-idx="${idx}" title="Marquer la saison comme vue">✓</button>
              </div>
            `).join("")}
          </div>
        </div>` : ""}

        ${showMusic ? `
        <div class="field">
          <label>Playlist(s)</label>
          <div id="playlistCheckboxes" style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            ${playlistNames.map(name=>{
              const current = (it.playlists||"").split(",").map(t=>t.trim()).filter(Boolean);
              const checked = current.includes(name);
              return `<label class="status-pill ${checked?"active":""}" style="cursor:pointer; ${checked?"background:var(--accent); color:#fff;":""}">
                <input type="checkbox" value="${escapeHtml(name)}" ${checked?"checked":""} style="display:none;" class="playlist-check">
                ${escapeHtml(name)}
              </label>`;
            }).join("") || `<span style="font-size:12.5px; color:var(--text-faint);">Aucune playlist pour l'instant.</span>`}
          </div>
          <div style="display:flex; gap:8px;">
            <input type="text" id="newPlaylistInline" placeholder="Nouvelle playlist…" style="flex:1;">
            <button class="btn btn-primary" id="addPlaylistInline" style="padding:8px 14px; font-size:12.5px;">Créer</button>
          </div>
        </div>` : ""}

        <details class="membership"><summary>Mes listes</summary>
          <div id="listChips"></div>
          <div class="field"><input id="newName" type="text" maxlength="70" aria-label="Nouvelle liste" placeholder="Nouvelle liste…"><button id="makeList" class="btn">Créer</button></div>
        </details>
        <div class="field">
          <label>Notes personnelles</label>
          <textarea id="notesArea" placeholder="Tes impressions, ce qu'il te reste à voir…">${escapeHtml(it.notes||"")}</textarea>
        </div>

        <div class="modal-actions">
          <button class="btn btn-danger" id="deleteItem">Corbeille</button><small id="autoState" role="status">Enregistrement automatique</small>
          <button class="btn btn-primary" id="saveItem">Fermer</button>
        </div>
      </div>
    `;

    document.getElementById("statusPills").addEventListener("click", (e)=>{
      const btn = e.target.closest(".status-pill");
      if(!btn) return;
      modal.querySelectorAll("#statusPills .status-pill").forEach(p=>{p.classList.remove("active"); p.style.background="";});
      btn.classList.add("active");
      btn.style.background = STATUS_COLORS[btn.dataset.status];
      modal.dataset.pendingStatus = btn.dataset.status;
    });
    modal.dataset.pendingStatus = it.status;

    let pendingRating = it.userRating || 0;
    const ratingSelect = document.getElementById("ratingSelect");
    ratingSelect.setAttribute("aria-label","Ma note");
    ratingSelect.addEventListener("change", ()=>{
      pendingRating = parseFloat(ratingSelect.value) || 0;
    });

    const originalTotal=Number(it.episodesWatched)||0;
    let resolveProgress=hasSeasons&&it.seasonsData.reduce((n,x)=>n+Number(x.watched||0),0)!==originalTotal;
    if(resolveProgress){
      const fix=document.createElement("button");fix.className="btn checkProgress40";fix.id="align40";
      fix.textContent="Le total indique "+originalTotal+" épisodes. Vérifie les saisons, puis utilise leur somme.";
      fix.onclick=()=>{
        const sum=all("#seasonsList input").reduce((n,x)=>n+Number(x.value),0);
        if(!confirm("Remplacer le total de "+originalTotal+" épisodes par "+sum+" selon les saisons ?"))return;
        resolveProgress=false;fix.remove();editSession.changed();
      };
      $("seasonsList").before(fix);
    }
    if(hasSeasons){
      document.getElementById("seasonsList").addEventListener("click", (e)=>{
        const btn = e.target.closest(".season-mark-done");
        if(!btn) return;
        const idx = btn.dataset.idx;
        const input = document.querySelector(`.season-watched-input[data-idx="${idx}"]`);
        if(input) input.value = input.max;
      });
    }

    if(showMusic){
      const plContainer = document.getElementById("playlistCheckboxes");
      plContainer.addEventListener("change", (e)=>{
        const cb = e.target.closest(".playlist-check");
        if(!cb) return;
        const label = cb.closest("label");
        label.classList.toggle("active", cb.checked);
        label.style.background = cb.checked ? "var(--accent)" : "";
        label.style.color = cb.checked ? "#fff" : "";
      });
      document.getElementById("addPlaylistInline").addEventListener("click", ()=>{
        const input = document.getElementById("newPlaylistInline");
        const val = input.value.trim();
        if(!val) return;
        if(!playlistNames.includes(val)){
          playlistNames.push(val);
          playlistNames.sort((a,b)=>a.localeCompare(b));
          savePlaylistNames();
        }
        if(!plContainer.querySelector(`input.playlist-check[value="${CSS.escape(val)}"]`)){
          const placeholder = plContainer.querySelector("span");
          if(placeholder) placeholder.remove();
          const label = document.createElement("label");
          label.className = "status-pill active";
          label.style.cursor = "pointer";
          label.style.background = "var(--accent)";
          label.style.color = "#fff";
          label.innerHTML = `<input type="checkbox" value="${escapeHtml(val)}" checked style="display:none;" class="playlist-check"> ${escapeHtml(val)}`;
          plContainer.appendChild(label);
        }
        input.value = "";
      });
      document.getElementById("newPlaylistInline").addEventListener("keydown", (e)=>{
        if(e.key === "Enter"){ e.preventDefault(); document.getElementById("addPlaylistInline").click(); }
      });
    }

    setupEditor(it,()=>{
      it.status = modal.dataset.pendingStatus;
      it.userRating = pendingRating;
      if(hasSeasons){
        let totalWatched = 0;
        document.querySelectorAll(".season-watched-input").forEach(input=>{
          const idx = parseInt(input.dataset.idx);
          const max = it.seasonsData[idx].total;
          const val = Math.min(max, Math.max(0, parseInt(input.value) || 0));
          it.seasonsData[idx].watched = val;
          totalWatched += val;
        });
        it.episodesWatched = resolveProgress?originalTotal:totalWatched;
      } else if(showEpisodes){
        it.episodesWatched = parseInt(document.getElementById("epWatched").value) || 0;
      }
      if(showGame){
        it.percentComplete = Math.min(100, Math.max(0, parseInt(document.getElementById("pctComplete").value) || 0));
        it.hoursPlayed = parseFloat(document.getElementById("hoursPlayed").value) || 0;
      }
      if(showMusic){
        const rankVal = parseInt(document.getElementById("rankInput").value);
        it.ranking = isNaN(rankVal) ? null : rankVal;
        const checkedPlaylists = [...document.querySelectorAll("#playlistCheckboxes .playlist-check:checked")].map(cb=>cb.value);
        it.playlists = checkedPlaylists.join(", ");
      }
      if(showBook){
        const totalVal = parseInt(document.getElementById("totalPagesInput").value);
        it.totalPages = isNaN(totalVal) || totalVal <= 0 ? null : totalVal;
        let cp = parseInt(document.getElementById("pageInput").value) || 0;
        if(it.totalPages) cp = Math.min(it.totalPages, cp);
        it.currentPage = Math.max(0, cp);
      }
      if($("itemMinutes")){
        const minutes=Number($("itemMinutes").value);
        it.runtime=Number.isInteger(minutes)&&minutes>0&&minutes<=1440?minutes:null;
      }
      it.notes = document.getElementById("notesArea").value;
      return structuredClone(it);
    });

    $("closeDetail").setAttribute("aria-label","Fermer");
    all("#detailModal .field, #settingsOverlay .field").forEach(linkLabel);
    if(showBook){
      $("totalPagesInput").oninput=()=>{$("pageInput").max=$("totalPagesInput").value || "";};
    }
    tonight.attach($("detailModal").querySelector(".modal-body"),it);
    // Les suggestions peuvent arriver après le début de la saisie.
    modal.querySelector(".modal-actions").before(...modal.querySelectorAll(".nightDuration,#identity,#similarSection"));
    cinema.show(modal,it);
    const grab=document.createElement("button");grab.id="grab40";grab.type="button";grab.setAttribute("aria-label","Fermer la fiche");grab.onclick=()=>finishEditor();modal.prepend(grab);
    tracking35.attach(it);
    if(activePopup?.id==="findOverlay"){
      const back=document.createElement("button");
      back.id="backSearch40";back.className="textAction";back.textContent="‹ Retour aux résultats";
      back.onclick=()=>{universal.back();finishEditor();};
      modal.querySelector(".modal-body").prepend(back);
    }
    showPopup("detailOverlay");
    modal.scrollTop=0;experience35.enter(origin35);
    const session=editSession;
    setTimeout(()=>{
      if(session!==editSession || !$("detailOverlay").classList.contains("open"))return;
      loadSimilar(it);
      loadNextEpisode(it);
    },200);
  }
  function linkLabel(el){
    const l=el.querySelector(":scope > label"), i=el.querySelector(":scope > input,:scope > textarea,:scope > select");
    if(l && i)l.htmlFor=i.id;
  }


  let nextEpRequestToken = 0;
  async function loadNextEpisode(it){
    const token = ++nextEpRequestToken;
    const el = document.getElementById("nextEpisodeInfo");
    if(!el) return;
    const planned=agenda.next(it);
    if(planned){
      el.textContent=planned;el.style.display="block";return;
    }
    if(it.category !== "serie"){ el.style.display = "none"; return; }
    const packet=cinema.canRead(it)?await cinema.obtain(it):null;
    const episode=packet?.next_episode_to_air;
    const info=packet?(episode?.air_date?{season:episode.season_number,episode:episode.episode_number,airDate:episode.air_date,name:episode.name}:null):await fetchNextEpisode(it);
    if(token !== nextEpRequestToken) return;
    if(!info){ el.style.display = "none"; return; }
    const d = new Date(info.airDate+"T12:00:00");
    const formatted = isNaN(d) ? info.airDate : d.toLocaleDateString("fr-FR", { day:"numeric", month:"long", year:"numeric" });
    const se = `S${String(info.season).padStart(2,"0")}E${String(info.episode).padStart(2,"0")}`;
    el.textContent = `▶ Prochain épisode ${se} · ${formatted}`;
    el.style.display = "block";
  }

  let similarRequestToken = 0;
  async function loadSimilar(it){
    const token = ++similarRequestToken;
    const section = document.getElementById("similarSection");
    const row = document.getElementById("similarRow");
    if(!section || !row) return;
    section.classList.remove("visible");
    if(it.category === "musique" || it.category === "livre"){ return; }
    let results = [];
    try{
      results = await fetchSimilarFor(it);
    }catch(e){ results = []; }
    if(token !== similarRequestToken) return; // une recherche plus récente a pris le relais
    const origin=recommendationIndex(fold,[it]);
    results=recommendations.unique(results.filter(r=>!origin.find(r)&&recommendations.eligible(r)));
    if(!results.length){ return; }
    row.innerHTML = "";
    row.dataset.wheelEnabled = ""; // le nœud est neuf à chaque ouverture (innerHTML du modal recréé)
    enableWheelHorizontalScroll(row);
    results.forEach(r=>{
      const dup = recommendations.known(r);
      const div = document.createElement("div");
      div.tabIndex=0;div.setAttribute("role","button");
      div.className = "similar-item" + (dup ? " is-dup" : "");
      div.innerHTML = `
        ${r.poster ? `<img src="${escapeHtml(cover(r))}" alt="" loading="lazy" decoding="async" data-fallback-title="${escapeHtml(r.title)}" data-fallback-class="similar-noposter" onerror="window.__imgFallback(this)">` : `<div class="similar-noposter">${escapeHtml(r.title)}</div>`}
        <div class="similar-title">${escapeHtml(r.title)}</div>
      `;
      div.addEventListener("click", ()=> dup ? finishEditor(()=>openDetail(dup.id)) : addFromResult(r));
      row.appendChild(div);
    });
    // Deux rAF : on laisse le navigateur "committer" max-height:0 avant de
    // basculer sur la valeur ouverte, sinon la transition ne se joue pas
    // (le contenu vient d'être inséré dans le même tick).
    requestAnimationFrame(()=> requestAnimationFrame(()=> section.classList.add("visible")));
  }

  /* Progression rapide et édition de fiche */
  let editSession=null;
  function episodeLimit(it){
    return it.seasonsData?.length ? it.seasonsData.reduce((n,s)=>n+Number(s.total),0) : it.totalEpisodes;
  }
  function quickAction(it){
    if(it.status==="termine")return null;
    if(["anime","serie"].includes(it.category)){
      const limit=episodeLimit(it);
      if(limit && it.episodesWatched>=limit)return null;
      return ["+1","Marquer l’épisode suivant comme vu"];
    }
    if(it.category==="livre")return ["+1","Avancer d’une page"];
    if(it.category==="jeu")return ["+1 %","Avancer d’un point"];
    return [icons.check,it.category==="musique"?"Marquer comme écouté":"Marquer comme vu"];
  }
  function refocus40(id,selector,parent=$("grid")){
    if(document.activeElement!==document.body)return;
    const match=[...parent.children].find(c=>c._row?.id===id);
    const target=match?.querySelector(selector)||match?.querySelector(".followOpen")||match||$("localQ");
    target.focus({preventScroll:true});
  }
  function connectQuick(card,it){
    const action=quickAction(it);
    if(!action||selectionMode)return;
    const b=document.createElement("button");
    b.className="advance";b.innerHTML=action[0];b.title=action[1];b.setAttribute("aria-label",b.title+" • "+it.title);
    b.onclick=async e=>{
      e.stopPropagation();
      if(b.disabled)return;
      const focused=document.activeElement===b,owner=card.parentElement;
      if(["serie","anime"].includes(it.category)){
        if(it.seasonsData?.length&&it.seasonsData.reduce((n,x)=>n+x.watched,0)!==(it.episodesWatched||0)){
          toast("Le total et les saisons diffèrent. Vérifie la progression dans la fiche.",{actionLabel:"Ouvrir",onAction:()=>openDetail(it.id)});return;
        }
        if(it.releaseState==="ongoing"&&Number.isInteger(it.airedCount)&&it.episodesWatched>=it.airedCount&&
           !confirm("Tu as vu les "+it.airedCount+" épisodes annoncés comme diffusés. Marquer le suivant comme vu malgré tout ?"))return;
      }
      b.disabled=true;
      const next=structuredClone(it);
      let done=false;
      if(["serie","anime"].includes(it.category)){
        if(next.seasonsData?.length){
          const season=next.seasonsData.find(s=>s.watched<s.total);
          if(!season){toast("Toutes les saisons sont terminées.");b.disabled=false;return;}
          season.watched++;
          next.episodesWatched=next.seasonsData.reduce((n,s)=>n+Number(s.watched||0),0);
        }else next.episodesWatched=(it.episodesWatched||0)+1;
        done=episodeLimit(next)>0 && next.episodesWatched>=episodeLimit(next);
      }else if(it.category==="livre"){
        next.currentPage=Math.min((it.currentPage||0)+1,it.totalPages||Infinity);
        done=next.totalPages && next.currentPage>=next.totalPages;
      }else if(it.category==="jeu"){
        next.percentComplete=Math.min(100,(it.percentComplete||0)+1);
        done=next.percentComplete===100;
      }else done=true;
      const caught=["serie","anime"].includes(next.category)&&next.releaseState==="ongoing"&&(done||next.airedCount>0&&next.episodesWatched>=next.airedCount);
      next.status=caught?"a_jour":done?"termine":"en_cours";
      try{
        const [saved]=await write({put:[next],guard:rows=>{
          if(rows.find(x=>x.id===it.id)!==it)throw new Error("Fiche déjà modifiée.");
        }});
        renderLibrary();
        if(focused)refocus40(it.id,".advance",owner);
        toast(it.title+" · "+(caught?"À jour":done?"Terminé":progressLabel(saved)),{duration:4200,actionLabel:"Annuler",onAction:async()=>{
          try{
            await write({put:[it],guard:rows=>{
              if(rows.find(x=>x.id===it.id)!==saved)throw new Error("La fiche a été modifiée depuis.");
            }});
            renderLibrary();
          }catch(err){report(err);}
        }});
      }catch(err){b.disabled=false;report(err);}
    };
    (card.querySelector(".poster-wrap")||card).append(b);
  }
  function setupEditor(it,readFields){
    const modal=$("detailModal");
    const saveState=$("autoState");
    const session={dirty:false,timer:null,pending:Promise.resolve(),closing:false,loading:false,revision:0};
    session.changed=changed;editSession=session;
    const listBox=$("listChips");
    const picked=new Set(it.lists||[]);
    function drawChips(){
      listBox.replaceChildren();
      for(const name of new Set([...names(),...picked])){
        const button=document.createElement("button");
        button.className="status-pill";
        button.textContent=name;
        button.setAttribute("aria-pressed",picked.has(name));
        button.onclick=()=>{
          if(picked.has(name))picked.delete(name);else picked.add(name);
          button.setAttribute("aria-pressed",picked.has(name));changed();
        };
        listBox.append(button);
      }
    }
    drawChips();
    $("makeList").onclick=()=>{
      const name=$("newName").value.trim();
      if(!name)return;
      picked.add(names().find(n=>byName(n,name)===0)||name);
      $("newName").value="";
      drawChips();changed();
    };
    $("newName").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();$("makeList").click();}};
    $("customTitle").value=it.title;
    const externalPoster=value=>/^https?:\/\//i.test(value||"")?value:"";
    $("posterUrl").value=externalPoster(it.poster);
    let poster=it.poster,original=it.originalPoster===undefined?it.poster:it.originalPoster;
    function drawPoster(){
      const box=modal.querySelector(".modal-poster");
      box.innerHTML=icons[it.category];
      if(poster){
        const image=new Image();
        image.alt="";image.onerror=()=>{box.innerHTML=icons[it.category];};
        image.src=cover({poster});
        box.replaceChildren(image);
      }
    }
    $("posterUrl").onchange=()=>{
      const url=$("posterUrl").value.trim();
      if(url&&!/^https?:\/\//i.test(url)){ $("posterUrl").setCustomValidity("Utilise un lien HTTP ou HTTPS.");return; }
      poster=url||null;drawPoster();changed();
    };
    $("posterUrl").oninput=()=>{$("posterUrl").setCustomValidity("");};
    $("resetPoster").onclick=()=>{
      poster=original||null;
      $("posterUrl").value=externalPoster(poster);
      $("posterUrl").setCustomValidity("");
      drawPoster();changed();
    };
    $("posterFile").onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      session.loading=true;
      saveState.textContent="Lecture de l’image…";
      try{
        if(!/^image\/(png|jpeg|webp|avif|gif)$/i.test(file.type))throw new Error("Choisis une image JPEG, PNG, GIF, AVIF ou WebP.");
        const data=await new Promise((ok,fail)=>{
          const reader=new FileReader();
          reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(reader.error);reader.readAsDataURL(file);
        });
        const test=new Image();test.src=data;await test.decode();
        poster=data;
        $("posterUrl").value="";$("posterUrl").setCustomValidity("");
        drawPoster();changed();
      }catch(e){report(e);saveState.textContent="Image non modifiée";}
      finally{session.loading=false;$("posterFile").value="";}
    };
    function changed(){
      if(editSession!==session || session.closing)return;
      session.dirty=true;
      session.revision++;
      saveState.textContent="Modifications en cours…";
      clearTimeout(session.timer);
      session.timer=setTimeout(()=>session.flush(false).catch(()=>{}),450);
    }
    session.flush=async(final)=>{
      clearTimeout(session.timer);
      if(!session.dirty)return session.pending;
      const title=$("customTitle").value.trim();
      $("customTitle").setCustomValidity(title?"":"Le titre est obligatoire.");
      const invalid=modal.querySelector("input:invalid");
      if(invalid){
        if(final){
          const d=invalid.closest("details");if(d)d.open=true;
          invalid.reportValidity();
        }
        saveState.textContent="Champ à vérifier";
        throw new Error("Corrige le champ indiqué avant de quitter.");
      }
      const row=readFields();
      row.title=title;row.poster=poster;row.lists=[...picked];
      if(poster!==original)row.originalPoster=original||null;
      else delete row.originalPoster;
      const rev=session.revision;
      session.dirty=false;saveState.textContent="Enregistrement…";
      const token=recovery35.begin(row);
      session.pending=write({put:[row]}).then(()=>{
        recovery35.done(token);
        if(editSession===session && session.revision===rev){
          saveState.textContent="Enregistré";
          modal.querySelector(".modal-title").textContent=title;
        }
        session.redraw=true;
      }).catch(e=>{
        if(editSession===session && session.revision===rev){
          session.dirty=true;saveState.textContent="Échec de l’enregistrement";report(e);
        }
        throw e;
      });
      return session.pending;
    };
    modal.oninput=e=>{
      if(!["newName","newPlaylistInline","posterFile","posterUrl","external35","extraName","extraKind"].includes(e.target.id))changed();
    };
    modal.onchange=e=>{if(e.target.matches("select,input[type=checkbox]")&&!e.target.closest("#extras35"))changed();};
    modal.onclick=e=>{
      if(e.target.closest("#statusPills button,.season-mark-done,#addPlaylistInline"))changed();
    };
    $("modalFavBtn").onclick=e=>{
      it.favorite=!it.favorite;
      updateFavButtonUI(e.currentTarget,it.favorite);
      changed();
    };
    $("planRelease").onclick=()=>finishEditor(()=>agenda.add(it.id));
    $("saveItem").onclick=()=>finishEditor();
    $("deleteItem").onclick=()=>finishEditor(()=>moveToBin([it.id]));
    $("closeDetail").onclick=()=>finishEditor();
  }
  async function finishEditor(callback){
    const session=editSession;
    if(!session)return;
    if(session.closing)return;
    if(session.loading){toast("Lecture de l’image en cours…");return;}
    if(document.activeElement===$("posterUrl"))$("posterUrl").blur();
    session.closing=true;
    try{
      const done=session.flush(true);
      $("detailModal").inert=true;
      await done;
    }catch(err){
      $("detailModal").inert=false;
      session.closing=false;
      if(!confirm(failureMessage(err)+"\nFermer en abandonnant les changements non enregistrés ?"))return;
      recovery35.discard();callback=null;
    }
    $("detailModal").inert=false;
    editSession=null;
    hidePopup();
    if(session.redraw)renderLibrary();
    if(callback)callback();
  }
  function backgroundSave(){if(editSession?.dirty)editSession.flush(false).catch(()=>{});recovery35.stash();}
  window.addEventListener("pagehide",backgroundSave);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)backgroundSave();});
  /* Listes, vues rapides et historique */
  const glyph=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  const binIcon=glyph("M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7");
  const markIcon=glyph("M6 3h12v18l-6-4-6 4z");
  const playIcon=glyph("M8 4l12 8-12 8z");
  const collectionIcon=glyph("M4 10h16v11H4zM6 6h12M9 2h6");
  let listFilter=null,smartFilter=false;
  const countText=n=>n+" titre"+(n===1?"":"s");
  const esc=escapeHtml;
  const byName=(a,b)=>a.localeCompare(b,"fr",{sensitivity:"base"});
  const names=()=>[...vault.state.names].sort(byName);
  const inList=(it,name)=>it.lists?.includes(name)||false;
  function twinRows(){return libraryTools.duplicates();}
  function displayDate(date){
    return new Date(date).toLocaleString("fr-FR",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});
  }
  function listTile(title,rows,icon,n,action,edit){
    const wrap=document.createElement("article");
    wrap.className="collection tint"+n%6;
    const pictures=rows.filter(it=>it.poster).slice(0,3).reverse().map(it=>'<img alt="" loading="lazy" src="'+esc(cover(it))+'" onerror="this.remove()">').join("");
    wrap.innerHTML='<button class="openCollection"><span class="albumIcon">'+icon+'</span><span class="covers">'+pictures+'</span><span class="albumText"><strong>'+esc(title)+'</strong><small>'+countText(rows.length)+'</small></span></button>';
    wrap.firstChild.onclick=action;
    if(edit){
      const pen=document.createElement("button");
      pen.className="icon-btn editCollection";pen.innerHTML=icons.pen;pen.title="Modifier la liste « "+title+" »";
      pen.onclick=edit;wrap.append(pen);
    }
    return wrap;
  }
  function browseList(name,mode){
    clearFilters();
    listFilter=name;
    smartFilter=!!mode;
    if(mode==="fav")favOnly=true;
    else if(mode)$("filterStatus").value=mode;
    go("library");
  }
  function renderLists(){
    const fixed=$("smartLists"), own=$("myLists");
    fixed.replaceChildren(
      listTile("Favoris",items.filter(r=>r.favorite),icons.heart,0,()=>browseList(null,"fav")),
      listTile("Pour plus tard",items.filter(r=>r.status==="a_voir"),markIcon,1,()=>browseList(null,"a_voir")),
      listTile("En cours",items.filter(r=>r.status==="en_cours"),playIcon,2,()=>browseList(null,"en_cours"))
    );
    own.replaceChildren();
    names().forEach((name,i)=>own.append(listTile(name,items.filter(r=>inList(r,name)),collectionIcon,i+3,()=>browseList(name),()=>editList(name))));
    const plus=document.createElement("button");
    plus.className="newTile";
    plus.innerHTML=icons.plus+(own.childElementCount?"Créer une liste":"Créer ma première liste");
    plus.onclick=()=>editList();
    own.append(plus);
    $("trashCount").textContent=vault.bin.length;
    $("snapCount").textContent=vault.history().length;
    $("twinCount").textContent=twinRows().size;
  }
  function editList(name=null,addIds=[]){
    const chosen=new Set(items.filter(r=>name && inList(r,name)).map(r=>r.id).concat(addIds));
    const version=vault.state.version;
    $("editHeading").textContent=name?"Modifier la liste":"Nouvelle liste";
    $("listName").value=name||"";
    $("listSearch").value="";
    $("removeList").hidden=!name;
    const warn=msg=>{$("listWarning").textContent=msg;};
    warn("");
    function draw(){
      const box=$("members");
      box.replaceChildren();
      $("chosenCount").textContent=countText(chosen.size);
      const rows=items.filter(r=>matches(r,$("listSearch").value)).sort((a,b)=>byName(a.title,b.title));
      if(!rows.length)box.textContent=items.length?"Aucun résultat.":"La liste peut rester vide. Ajoute des titres depuis leurs fiches.";
      for(const row of rows){
        const label=document.createElement("label");
        label.innerHTML='<input type="checkbox"><span>'+esc(row.title)+'</span><small>'+CAT_LABELS[row.category]+' '+esc(row.year)+'</small>';
        const cb=label.firstChild;cb.checked=chosen.has(row.id);
        cb.onchange=()=>{
          if(cb.checked)chosen.add(row.id);else chosen.delete(row.id);
          $("chosenCount").textContent=countText(chosen.size);
        };
        box.append(label);
      }
    }
    async function apply(remove){
      const next=$("listName").value.trim();
      if(!remove && !next){warn("Saisis un nom de liste.");$("listName").focus();return;}
      if(!remove && names().some(v=>v!==name && byName(v,next)===0)){warn("Ce nom est déjà utilisé.");return;}
      if(remove&&!confirm("Supprimer cette liste ? Les titres resteront dans ta bibliothèque."))return;
      const put=[];
      for(const it of items){
        const included=!remove && chosen.has(it.id);
        const had=name && inList(it,name);
        if(had && included && next===name || !had && !included)continue;
        const lists=(it.lists||[]).filter(n=>n!==name);
        if(included)lists.push(next);
        put.push({...it,lists});
      }
      const updated=names().filter(v=>v!==name);
      if(!remove)updated.push(next);
      try{
        await write({names:updated,put,expected:version,reason:remove?"Avant suppression de liste":null});
        if(listFilter===name && name)listFilter=remove?null:next;
        hidePopup();
        if(selectionMode)toggleSelectionMode(true);
        renderLibrary();renderLists();
        toast(remove?"Liste supprimée":"Liste enregistrée");
      }catch(err){warn(failureMessage(err));}
    }
    $("listSearch").oninput=draw;
    $("listName").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)apply(false);};
    $("saveList").onclick=()=>apply(false);
    $("removeList").onclick=()=>apply(true);
    draw();showPopup("listOverlay","listName");
  }
  function bulkLists(){
    const menu=$("bulkLists");
    menu.length=0;
    menu.add(new Option("Ajouter à une liste…",""));
    menu.add(new Option("+ Nouvelle liste","new"));
    for(const name of names())menu.add(new Option(name,"name:"+name));
  }
  function showListBar(){
    $("moreFilters").classList.toggle("using", $("sortBy").value!=="added_desc"||$("filterStatus").value!=="all"|| (libraryFilterCat==="musique"&&$("filterPlaylist").value!=="all"));
    $("listContext").hidden=listFilter===null;
    $("listContextName").textContent=listFilter||"";
    $("grid").classList.toggle("selecting",selectionMode);
    $("bulkLists").disabled=!selectedIds.size;
    if(currentView==="lists")renderLists();
  }
  function afterReplace(){
    selectionMode=false;
    selectedIds.clear();
    $("selectModeBtn").classList.remove("active-tool");
    updateBulkBar();
    clearFilters();
    syncPlaylistNamesFromItems();
    renderLibrary();
    if(currentView==="stats")renderStats();
  }
  function clearFilters(){
    libraryTools.clear();listFilter=null;smartFilter=false;favOnly=false;$("localQ").value="";
    libraryFilterCat="all";
    for(const id of ["filterStatus","filterPlaylist","sortBy"])$(id).selectedIndex=0;
    $("libraryCatTabs").scrollLeft=0;
  }
  async function moveToBin(ids){
    try{
      await write({remove:ids});
      if(selectionMode)toggleSelectionMode(true);
      renderLibrary();
      toast(countText(ids.length)+(ids.length===1?" déplacé":" déplacés")+" dans la corbeille",{
        duration:6000,actionLabel:"Annuler",onAction:()=>recoverRows(ids)
      });
    }catch(err){report(err);}
  }
  async function recoverRows(ids){
    try{
      const remove=[],put=[];
      for(const it of vault.bin.filter(it=>ids.includes(it.id))){
        if(it.externalId!=null && items.concat(put).some(a=>itemMergeKey(a)===itemMergeKey(it)))continue;
        const {id,deletedAt,...copy}=it;
        remove.push(id);put.push(copy);
      }
      if(put.length)await write({put,forget:remove});
      renderLibrary();
      if(activePopup===$("archiveOverlay"))archive("trash");
      toast(put.length===ids.length?countText(put.length)+(put.length===1?" restauré":" restaurés"):"Les doublons sont restés dans la corbeille.");
    }catch(err){report(err);}
  }
  function archive(kind){
    const bin=kind==="trash",dupes=kind==="twins";
    const box=$("archiveRows");
    $("archiveHeading").textContent=bin?"Corbeille":dupes?"Doublons possibles":"Historique";
    $("archiveDesc").textContent=bin?"Les titres restent sur cet appareil jusqu’à leur restauration ou leur suppression définitive.":dupes?"Identifiant commun ou titre proche dans une même catégorie, avec année et auteur compatibles. Ouvre les fiches pour les comparer.":"Les 7 dernières copies locales de tes fiches et listes. Une copie est créée avant la première modification de la journée et avant les remplacements.";
    const main=$("archiveMain"),empty=$("purgeBin");
    $("archiveRows").classList.toggle("compare31",dupes);
    main.hidden=dupes||bin&&!vault.bin.length;
    main.textContent=bin?"Tout restaurer":"Créer une sauvegarde";
    empty.hidden=!bin||!vault.bin.length;
    main.onclick=async()=>{
      if(bin)return recoverRows(vault.bin.map(it=>it.id));
      try{await write({manual:true,reason:"Sauvegarde manuelle"});archive(kind);renderLibrary();}catch(e){report(e);}
    };
    empty.onclick=async()=>{
      if(!confirm("Vider définitivement la corbeille ? Les sauvegardes antérieures restent disponibles."))return;
      try{await write({forget:vault.bin.map(it=>it.id)});archive(kind);renderLibrary();}catch(e){report(e);}
    };
    const twinIds=dupes?twinRows():null;
    const rows=bin?[...vault.bin].reverse():dupes?items.filter(it=>twinIds.has(it.id)).sort((a,b)=>byName(a.title,b.title)):vault.history();
    box.replaceChildren();
    if(!rows.length)box.textContent=bin?"La corbeille est vide.":dupes?"Aucun doublon détecté.":"Aucune sauvegarde sur cet appareil.";
    for(const row of rows){
      const entry=document.createElement("div");
      const sub=bin?displayDate(row.deletedAt):dupes?[libraryTools.reason(row.id),CAT_LABELS[row.category],row.year,row.artist||row.author,row.source,STATUS_LABELS[row.status],progressLabel(row),row.userRating?row.userRating+"/10":"",String(row.notes||"").slice(0,65)].filter(Boolean).join(" · "):countText(row.count)+" · "+displayDate(row.time);
      entry.innerHTML='<div><strong>'+esc(bin||dupes?row.title:row.label)+'</strong><small>'+esc(sub)+'</small></div><button class="btn">'+(dupes?"Ouvrir":"Restaurer")+'</button>';
      entry.lastChild.onclick=async()=>{
        if(dupes)return openDetail(row.id);
        if(bin)return recoverRows([row.id]);
        if(!confirm("Remplacer la bibliothèque par cette copie de "+countText(row.count)+" ? Une sauvegarde de la collection actuelle sera créée."+(cloudEndpoint()?" La restauration sera synchronisée.":"")))return;
        try{
          const version=vault.state.version;
          const snap=await vault.readSnapshot(row.id);
          if(!snap)throw new Error("Cette copie n’est plus disponible.");
          await write({replace:snap.items,names:snap.names,reason:"Avant restauration",expected:version});
          hidePopup();afterReplace();go("library");toast("Sauvegarde restaurée");
        }catch(e){report(e);}
      };
      if(!dupes){
        const del=document.createElement("button");
        del.className="icon-btn";del.innerHTML=binIcon;
        del.title=bin?"Supprimer définitivement":"Supprimer cette sauvegarde";
        del.onclick=async()=>{
          if(!confirm(del.title+" ?"))return;
          try{await write(bin?{forget:[row.id]}:{drop:row.id});archive(kind);renderLibrary();}catch(e){report(e);}
        };
        entry.append(del);
      }
      box.append(entry);
    }
    showPopup("archiveOverlay");
  }

  /* L’import conserve le parcours par fichier et par collage de la version 2.1. */
  let resolveImport=null;
  function chooseImport(copies,backup){
    $("restoreOptions").hidden=!backup?.profile;
    $("restoreProfile").checked=false;
    const plan=mergeRows(items,copies);
    $("reviewTotal").textContent="Sauvegarde de "+countText(copies.length);
    $("reviewDesc").textContent=countText(items.length)+" dans ta bibliothèque. "+plan.added+(plan.added===1?" ajout possible, ":" ajouts possibles, ")+plan.matched+(plan.matched===1?" correspondance.":" correspondances.")+(cloudEndpoint()?" Les changements seront synchronisés.":"");
    if(backup?.uncertain)$("reviewDesc").textContent+=" Écarts entre saisons et total à vérifier dans les fiches ("+backup.uncertain+").";
    if(plan.distinct)$("reviewDesc").textContent+=" Titres homonymes conservés séparément avec leurs références distinctes.";
    $("mergeInfo").textContent="Garde tes fiches actuelles, réunit leurs listes et ajoute les titres absents. Résultat : "+countText(plan.merged.length)+".";
    $("replaceInfo").textContent="Restaure "+countText(copies.length)+" depuis le fichier. Une copie locale de la collection actuelle sera conservée si elle contient des titres.";
    $("mergeChoice").disabled=!copies.length;
    $("replaceChoice").disabled=false;
    showPopup("reviewOverlay",copies.length?"mergeChoice":"cancelReview");
    return new Promise(resolve=>{
      resolveImport=resolve;
      $("mergeChoice").onclick=()=>{resolveImport=null;resolve({replace:plan.merged,names:[...vault.state.names,...(backup?.names||[])],reason:"Avant fusion JSON"});};
      $("replaceChoice").onclick=()=>{
        if((items.length||vault.state.names.length) && !confirm("Remplacer les "+items.length+" titres et "+vault.state.names.length+" listes par cette sauvegarde ?"))return;
        resolveImport=null;
        resolve({replace:copies,reason:"Avant import JSON",names:backup?.names||[]});
      };
    });
  }
  // Le profil reste séparé des titres, y compris dans Firebase.
  const profileKey=ownKey("appearance25");
  const homeLabels={headliner:"À la une",tonightShelf:"Ce soir",homeResume:"À suivre",discoverShelf:"À découvrir",shortcuts:"Ajouter par catégorie"};
  const homeKeys=Object.keys(homeLabels);
  const tints={
    blue:["Bleu","#0869d2","#70baff","#3298ff"],
    violet:["Violet","#7544ce","#c1a5ff","#9c70f5"],
    pink:["Framboise","#be235f","#ff93bc","#f45190"],
    amber:["Mandarine","#b34809","#ffae70","#f78937"],
    green:["Émeraude","#087554","#6ddcb4","#19b98d"],
    teal:["Turquoise","#046d84","#63d9eb","#18b4d2"]
  };
  const portraits={
    initials:["Initiales",'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>'],
    movies:["Cinéma",'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>'],
    cat:["Chat",'<path d="M4 10V4l5 3a13 13 0 0 1 6 0l5-3v6a7 7 0 0 1-1 8c-3 3-11 3-14 0a7 7 0 0 1-1-8Z"/><path d="M8 12v1m8-1v1m-5 2h2"/>'],
    game:["Jeux",'<path d="M3 10Q4 5 8 6q4 1 8 0 4-1 5 4l1 7q-1 4-6-1H8q-5 5-6 1Z"/><path d="M6 11h4m-2-2v4m8-1h.1m2-2h.1"/>'],
    music:["Musique",'<path d="M4 14V11a8 8 0 1 1 16 0v3"/><rect x="3" y="12" width="5" height="8" rx="2"/><rect x="16" y="12" width="5" height="8" rx="2"/>'],
    star:["Étoile",'<path d="m12 3 3 6 6.5 1-4.8 4.7 1.2 6.3-5.9-3-5.9 3 1.2-6.3L2.5 10 9 9Z"/>']
  };
  const profileIcon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
  function readProfile(){
    let p;
    try{p=JSON.parse(localStorage.getItem(profileKey));}catch{}
    return cleanProfile(p,true);
  }
  function cleanProfile(p,legacy=false){
    if(!p||typeof p!=="object")p={};
    const pick=(key,choices,fallback)=>{
      const value=p[key]??(legacy?localStorage.getItem("mw22_"+key):null);
      return choices.includes(value)?value:fallback;
    };
    const order=Array.isArray(p.order)?p.order.filter(x=>homeKeys.includes(x)):[];
    if(order.length&&!order.includes("tonightShelf")){
      const at=order.indexOf("headliner");
      order.splice(at+1,0,"tonightShelf");
    }
    const hidden=Array.isArray(p.hidden)?p.hidden.filter(x=>homeKeys.includes(x)):[];
    return {
      name:typeof p.name==="string"?p.name.slice(0,32):"",
      avatar:pick("avatar",Object.keys(portraits),"initials"),
      photo:typeof p.photo==="string"&&p.photo.length<=180000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(p.photo)?p.photo:"",
      theme:pick("theme",["auto","light","dark","oled"],"dark"),
      accent:pick("accent",Object.keys(tints),"blue"),
      size:pick("size",["small","normal","large"],"normal"),
      shape:pick("shape",["grid","rows"],"grid"),
      discovery:pick("discovery",["trends","taste","local"],"trends"),
      start:pick("start",["auto","home","library","calendar"],"auto"),
      order:[...new Set([...order,...homeKeys])],
      hidden:homeKeys.some(k=>k!=="homeResume"&&!hidden.includes(k))?hidden:[]
    };
  }
  let profile=readProfile(), draft=null, photoRequest=0, baseProfile;
  function paintAvatar(node,p){
    node.replaceChildren();
    if(p.photo){
      const image=new Image();image.alt="";image.src=p.photo;node.append(image);
    }else if(p.avatar==="initials"&&p.name.trim()){
      const words=p.name.trim().split(/\s+/);
      node.textContent=[...new Set([0,words.length-1])].map(i=>Array.from(words[i])[0]).join("").toLocaleUpperCase("fr");
    }else node.innerHTML=profileIcon(portraits[p.avatar][1]);
  }
  function setAppearance(){
    const doc=document.documentElement;
    const {theme,accent,shape,size}=draft||profile;
    const light=theme==="light"||theme==="auto"&&matchMedia("(prefers-color-scheme:light)").matches;
    doc.dataset.theme=light?"light":theme==="oled"?"oled":"dark";
    document.querySelector('meta[name="theme-color"]').content=light?"#f6f6f8":theme==="oled"?"#000000":"#0b0b0e";
    const [,base,bright,swatch]=tints[accent];
    doc.style.setProperty("--accent",base);
    doc.style.setProperty("--interactive",light?base:bright);
    doc.style.setProperty("--accent-soft",light?base+"15":swatch+"26");
    doc.style.setProperty("--spark",swatch);
    mark("#modes button",b=>b.dataset.theme===theme);
    doc.dataset.shape=shape;
    doc.dataset.size=size;
    mark("#shapes button",b=>b.dataset.shape===shape);
    $("cardSize").disabled=shape==="rows";
    $("cardSize").value=size;
    requestAnimationFrame(checkArrows);
  }
  function applyProfile(){
    setAppearance();
    paintAvatar($("myBadge"),profile);
    $("profileBtn").title=profile.name?profile.name+" · Mon profil":"Mon profil";
    let last=null;
    for(const key of profile.order){
      const block=$(key);
      block.hidden=profile.hidden.includes(key)||(key==="headliner"&&!highlights.length)||(key==="homeResume"&&$("resumeSection").style.display==="none");
      if(!last){if($("homeView").firstElementChild!==block)$("homeView").prepend(block);}
      else if(last.nextElementSibling!==block)last.after(block);
      last=block;
    }
    if(currentView==="home")visitHome();
  }
  function changeAppearance(field,value){
    const next={...readProfile(),[field]:value};
    try{localStorage.setItem(profileKey,JSON.stringify(next));profile=next;profiles.changed();}
    catch{toast("Espace insuffisant pour enregistrer cette préférence.");}
    setAppearance();
  }
  function updatePreview(){
    paintAvatar($("profilePreview"),draft);
    $("removePhoto").hidden=!draft.photo;
    mark("#avatars button",b=>!draft.photo&&b.dataset.avatar===draft.avatar);
    mark("#profileModes button",b=>b.dataset.mode===draft.theme);
    mark("#profileSizes button",b=>b.dataset.size===draft.size);
    mark("#accents button",b=>b.dataset.accent===draft.accent);
    mark("#feedModes button",b=>b.dataset.feed===draft.discovery);
    $("feedHelp").textContent={
      trends:"Films et séries de la semaine via TMDB, animés du moment via AniList sans clé. Actualisation toutes les 6 h.",
      taste:"Les tendances sont triées sur cet appareil selon tes genres favoris, tes notes et les titres terminés. Tes goûts restent privés.",
      local:"Utilise uniquement la sélection intégrée pour ces deux rubriques, sans interroger les API."
    }[draft.discovery];
    mark("#startViews button",b=>b.dataset.start===draft.start);
    setAppearance();
  }
  function profileError(msg=""){
    $("profileError").hidden=!msg;
    $("profileError").textContent=msg;
  }
  function renderOrder(){
    $("homeOrder").replaceChildren();
    draft.order.forEach((key,i)=>{
      const line=document.createElement("div");
      const label=homeLabels[key];
      line.dataset.section=key;
      line.innerHTML='<label><input type="checkbox" class="homeSwitch"><span>'+label+'</span></label>';
      const toggle=line.querySelector("input");
      toggle.checked=!draft.hidden.includes(key);
      toggle.onchange=()=>{
        if(!toggle.checked&&!draft.order.some(x=>x!==key&&x!=="homeResume"&&!draft.hidden.includes(x))){
          toggle.checked=true;profileError("Garde au moins une rubrique visible en plus de « À suivre ».");return;
        }
        profileError();
        draft.hidden=draft.hidden.filter(x=>x!==key);
        if(!toggle.checked)draft.hidden.push(key);
      };
      for(const delta of [-1,1]){
        const btn=document.createElement("button"),j=i+delta;
        btn.className="icon-btn";
        btn.title=(delta<0?"Monter":"Descendre")+" · "+label;
        btn.setAttribute("aria-label",btn.title);
        btn.innerHTML=profileIcon(delta<0?'<path d="m6 15 6-6 6 6"/>':'<path d="m6 9 6 6 6-6"/>');
        btn.disabled=j<0||j>=draft.order.length;
        btn.onclick=()=>{
          [draft.order[i],draft.order[j]]=[draft.order[j],draft.order[i]];
          renderOrder();
          const buttons=$("homeOrder").children[j].querySelectorAll("button");
          const target=buttons[delta<0?0:1];
          (target.disabled?buttons[delta<0?1:0]:target).focus({preventScroll:true});
          $("orderStatus").textContent=label+" en position "+(j+1);
        };
        line.append(btn);
      }
      $("homeOrder").append(line);
    });
  }
  function profilePage(index){
    mark("#profileTabs button",(_,i)=>i===index);
    $("identityPane").hidden=index!==0;
    $("layoutPane").hidden=index!==1;
    profileError();
  }
  function closeProfile(){
    ++photoRequest;
    draft=null;
    $("profileName").value="";
    $("profilePreview").replaceChildren();
    $("profileUpload").value="";
    profile=readProfile();
    applyProfile();
  }
  function choosePortrait(key){
    ++photoRequest;
    $("saveProfile").disabled=false;
    draft.photo="";draft.avatar=key;
    profileError();updatePreview();
  }
  async function loadPhoto(file){
    if(!file||!draft)return;
    const task=++photoRequest;
    $("saveProfile").disabled=true;
    profileError();
    let bitmap;
    try{
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12*1024*1024)
        throw Error();
      bitmap=await createImageBitmap(file);
      if(task!==photoRequest)return;
      const side=Math.min(bitmap.width,bitmap.height);
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=256;
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="#202027";ctx.fillRect(0,0,256,256);
      ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,256,256);
      draft.photo=canvas.toDataURL("image/jpeg",.88);
      updatePreview();
    }catch{if(task===photoRequest)profileError("Photo illisible. Choisis une image JPEG, PNG ou WebP de 12 Mo maximum.");}
    finally{bitmap?.close();if(task===photoRequest)$("saveProfile").disabled=false;}
  }
  function initProfile(){
    for(const [key,[label,svg]] of Object.entries(portraits)){
      const b=document.createElement("button");
      b.dataset.avatar=key;b.title=label;b.setAttribute("aria-label",label);
      b.innerHTML=profileIcon(svg);
      b.onclick=()=>choosePortrait(key);
      $("avatars").append(b);
    }
    for(const [key,[label,,,color]] of Object.entries(tints)){
      const b=document.createElement("button");
      b.dataset.accent=key;b.title=label;b.setAttribute("aria-label",label);
      b.style.setProperty("--swatch",color);
      b.innerHTML=profileIcon('<path d="m5 12 5 5L19 7"/>');
      b.onclick=()=>{draft.accent=key;updatePreview();};
      $("accents").append(b);
    }
    $("profileBtn").onclick=()=>{
      draft=readProfile();baseProfile=localStorage.getItem(profileKey);
      $("includeSeen").checked=includeSeen;
      $("profileName").value=draft.name;
      $("profileScope").textContent=profiles.enabled()?"Le profil, y compris ta photo, est synchronisé avec ton compte.":fbAuth?"Ce profil reste sur cet appareil. Active sa synchronisation dans Réglages → Cloud.":"Ce profil est enregistré dans ce navigateur.";
      $("saveProfile").disabled=false;
      profilePage(0);updatePreview();renderOrder();
      showPopup("profileOverlay");
    };
    all("#profileTabs button").forEach((b,i)=>b.onclick=()=>profilePage(i));
    $("profileName").oninput=e=>{draft.name=e.target.value.trim();paintAvatar($("profilePreview"),draft);};
    $("choosePhoto").onclick=()=>$("profileUpload").click();
    $("profileUpload").onchange=e=>{loadPhoto(e.target.files[0]);e.target.value="";};
    $("removePhoto").onclick=()=>choosePortrait("initials");
    all("#profileModes button").forEach(b=>b.onclick=()=>{draft.theme=b.dataset.mode;updatePreview();});
    all("#profileSizes button").forEach(b=>b.onclick=()=>{draft.size=b.dataset.size;updatePreview();});
    all("#startViews button").forEach(b=>b.onclick=()=>{draft.start=b.dataset.start;updatePreview();});
    all("#feedModes button").forEach(b=>b.onclick=()=>{draft.discovery=b.dataset.feed;updatePreview();});
    $("resetHome").onclick=()=>{
      $("includeSeen").checked=false;
      draft.discovery="trends";
      draft.order=homeKeys.slice();draft.hidden=[];draft.start="auto";
      renderOrder();profileError();updatePreview();
    };
    $("saveProfile").onclick=()=>{
      if(baseProfile!==localStorage.getItem(profileKey)){
        profileError("Profil modifié dans une autre fenêtre. Ferme et rouvre le profil avant de réessayer.");return;
      }
      const nextSeen=$("includeSeen").checked;
      const changed=JSON.stringify(draft)!==JSON.stringify(profile);
      try{
        if(nextSeen!==includeSeen)localStorage.setItem(seenKey,nextSeen?"1":"0");
        if(changed)localStorage.setItem(profileKey,JSON.stringify(draft));
        includeSeen=nextSeen;
      }
      catch{profileError("Stockage plein. Retire la photo ou libère de l’espace, puis réessaie.");return;}
      if(changed){taste.reset();profiles.changed();}
      hidePopup();toast("Profil enregistré");
    };
    window.addEventListener("storage",e=>{
      if(e.key===seenKey){includeSeen=e.newValue==="1";if(currentView==="home")liveHome.publish();}
      if(e.key===profileKey&&!draft){profile=readProfile();applyProfile();}
      if([ownKey("hideTabs"),ownKey("categories")].includes(e.key)){
        try{
          const values=JSON.parse(localStorage.getItem(ownKey("categories"))||"{}");
          categoryVisibility=normalizePreferences({categories:values}).categories;
          applyCategories();renderLibrary();
        }catch{}
      }
    });
    applyProfile();
  }

  function initExtras(){
    $("bulkLists").onchange=async e=>{
      const choice=e.target.value;e.target.selectedIndex=0;
      if(!choice)return;
      if(choice==="new")return editList(null,[...selectedIds]);
      const name=choice.slice(5);
      const put=items.filter(it=>selectedIds.has(it.id)&&!inList(it,name)).map(it=>({...it,lists:[...(it.lists||[]),name]}));
      try{
        if(put.length)await write({put});
        toggleSelectionMode(true);toast("Liste mise à jour");
      }catch(err){report(err);}
    };
    $("bulkDeleteBtn").onclick=()=>moveToBin([...selectedIds]);
    $("bulkStatusSelect").onchange=async e=>{
      const status=e.target.value;
      if(!status)return;
      const put=items.filter(it=>selectedIds.has(it.id)).map(it=>({...it,status}));
      e.target.selectedIndex=0;
      try{
        await write({put,reason:"Avant modification groupée"});
        toggleSelectionMode(true);
        toast("Statut mis à jour pour "+countText(put.length));
      }catch(err){report(err);}
    };
    $("createList").onclick=()=>editList();
    $("manageList").onclick=()=>editList(listFilter);
    $("exitList").onclick=()=>{clearFilters();go("lists");};
    all("[data-archive]").forEach(b=>b.onclick=()=>archive(b.dataset.archive));
    all("[data-mystats]").forEach(b=>b.onclick=()=>{hidePopup();go("stats");});
    all("#shapes button,#modes button").forEach(b=>b.onclick=()=>{
      const prop=b.dataset.shape?"shape":"theme";
      changeAppearance(prop,b.dataset[prop]);
    });
    $("cardSize").onchange=e=>changeAppearance("size",e.target.value);
    matchMedia("(prefers-color-scheme:light)").addEventListener("change",()=>setAppearance());
    initProfile();
    for(const id of ["moreActions","moreFilters"]){
      const btn=$(id);
      btn.onclick=()=>btn.setAttribute("aria-expanded",btn.getAttribute("aria-expanded")!=="true");
    }
    applyCategories();
  }
  function applyCategories(){
    taste.reset();
    for(const b of all("#libraryCatTabs button,#types button")){
      const cat=b.dataset.cat||b.dataset.add;
      b.hidden=localStorage.getItem(ownKey("hideTabs"))==="1" && categoryVisibility[cat]===false;
    }
    if(localStorage.getItem(ownKey("hideTabs"))==="1" && categoryVisibility[libraryFilterCat]===false)libraryFilterCat="all";
  }
  /* ===================== Stats ===================== */
  function renderStats(){
    const grid = document.getElementById("statsGrid");
    const total = items.length;
    const byCat = {};
    const byStatus = {};
    let totalMinutes = 0;
    const genreCounts = Object.create(null);

    items.forEach(it=>{
      byCat[it.category] = (byCat[it.category]||0) + 1;
      byStatus[it.status] = (byStatus[it.status]||0) + 1;
      (it.genres||[]).forEach(g=> genreCounts[g] = (genreCounts[g]||0) + 1);
      if(it.status === "termine"){
        if(it.category === "film") totalMinutes += it.runtime || 110;
        else if(it.category === "serie") totalMinutes += (it.episodesWatched || it.totalEpisodes || 0) * (it.runtime || 42);
        else if(it.category === "anime") totalMinutes += (it.episodesWatched || it.totalEpisodes || 0) * 24;
        else if(it.category === "jeu") totalMinutes += (it.hoursPlayed || 0) * 60;
        else if(it.category === "livre") totalMinutes += (it.totalPages || it.currentPage || 0) * 1.5;
      } else {
        if(it.category === "serie" || it.category === "anime") totalMinutes += (it.episodesWatched||0) * (it.category === "anime" ? 24 : (it.runtime||42));
        if(it.category === "jeu") totalMinutes += (it.hoursPlayed||0) * 60;
        if(it.category === "livre") totalMinutes += (it.currentPage||0) * 1.5;
      }
    });

    const totalHours = Math.round(totalMinutes / 60);
    const cards = [
      {num: total, lbl:"Titres suivis"},
      {num: byCat.film||0, lbl:"Films"},
      {num: byCat.serie||0, lbl:"Séries"},
      {num: byCat.anime||0, lbl:"Animés"},
      {num: byCat.jeu||0, lbl:"Jeux vidéo"},
      {num: byCat.musique||0, lbl:"Musiques"},
      {num: byCat.livre||0, lbl:"Livres"},
      {num: byStatus.termine||0, lbl:"Terminés"},
      {num: byStatus.en_cours||0, lbl:"En cours"},
      {num: totalHours, lbl:"Heures estimées"},
    ];
    grid.innerHTML = cards.map(c=>`<div class="stat-card"><div class="num">${c.num}</div><div class="lbl">${c.lbl}</div></div>`).join("");

    drawGenreChart(genreCounts);
  }

  function drawGenreChart(counts){
    const entries=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,8);
    $("genreChart").innerHTML=entries.length ? entries.map(([name,v])=>
      '<div class="graph"><span>'+escapeHtml(name)+'</span><div class="progress-bar"><div style="width:'+100*v/entries[0][1]+'%"></div></div><b>'+v+'</b></div>'
    ).join("") : "Les genres apparaîtront ici dès que tes fiches en contiendront.";
  }
  /* ===================== Export / Import ===================== */
  function exportPortable(){
    downloadJSON({format:"MiWatchList",version:3,exportedAt:new Date().toISOString(),
      items,names:vault.state.names,preferences:capturePreferences()},"profil");
  }
  function exportData(){downloadJSON(items,"export");}
  function downloadJSON(data,label){
    const blob = new Blob([JSON.stringify(data, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download="miwatchlist_"+label+"_"+new Date().toISOString().slice(0,10)+".json";
    a.click();
    URL.revokeObjectURL(url);
    localStorage.setItem(ownKey("last_export"), new Date().toISOString());
    checkBackupReminder();
    toast("Export lancé");
  }

  function imageUrlToDataURL(url){
    return new Promise(async (resolve, reject)=>{
      try{
        const res = await fetch(url);
        if(!res.ok) throw new Error("HTTP " + res.status);
        const blob = await res.blob();
        const reader = new FileReader();
        reader.onload = ()=> resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      }catch(e){ reject(e); }
    });
  }

  async function exportDataWithImages(){
    const btn = document.getElementById("exportImagesBtn");
    const progressEl = document.getElementById("exportImagesProgress");
    const withPoster = items.filter(it => it.poster && !it.poster.startsWith("data:"));
    const total = withPoster.length;
    btn.disabled = true;
    btn.textContent = "Conversion en cours…";

    let done = 0, failed = 0;
    const exportItems = [];
    for(const it of items){
      const copy = Object.assign({}, it);
      if(it.poster && !it.poster.startsWith("data:")){
        try{
          const source=cover(it);
          if(source.startsWith("assets/") && location.protocol==="file:"){
            const key=catalog.find(c=>c.poster===it.poster)?.key;
            if(!window.miOfflineCovers){
              await new Promise((ok,fail)=>{
                const script=document.createElement("script");
                script.onload=ok;
                script.onerror=fail;
                script.src="assets/affiches.js";
                document.head.appendChild(script);
              });
            }
            if(!window.miOfflineCovers?.[key])throw new Error("Image absente");
            copy.poster=window.miOfflineCovers[key];
          }else{
            copy.poster=source.startsWith("data:")?source:await imageUrlToDataURL(source);
          }
        }catch(e){
          try{copy.poster=await imageUrlToDataURL(it.poster);}catch(_){failed++;} // on garde l'URL d'origine si la conversion échoue (CORS, image supprimée, etc.)
        }
        done++;
        progressEl.textContent = `Conversion des images… ${done}/${total}`;
      }
      exportItems.push(copy);
    }

    const blob = new Blob([JSON.stringify(exportItems)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `miwatchlist_export_complet_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    localStorage.setItem(ownKey("last_export"), new Date().toISOString());
    checkBackupReminder();

    btn.disabled = false;
    btn.textContent = "Exporter avec images incluses";
    progressEl.textContent = failed > 0
      ? `Terminé — ${failed} image(s) n'ont pas pu être intégrée(s) (lien conservé à la place).`
      : "";
    toast(`Export complet terminé (${exportItems.length} titres)`);
  }
  // La sélection doit rester intacte tant que la lecture asynchrone n’est pas finie.
  function readWithFileReader(file){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error || new Error("Lecture impossible"));
      reader.onabort=()=>reject(new Error("Lecture interrompue"));
      reader.readAsText(file,"UTF-8");
    });
  }

  async function readBackup(file){
    const methods=[()=>readWithFileReader(file)];
    if(typeof file.arrayBuffer==="function"){
      methods.push(async()=>new TextDecoder("utf-8").decode(await file.arrayBuffer()));
    }
    if(typeof file.text==="function") methods.push(()=>file.text());
    let lastError;
    for(const read of methods){
      try{
        const text=await read();
        if(typeof text==="string" && (text.length || !file.size))return text;
      }catch(err){lastError=err;}
    }
    throw lastError || new Error("Fichier inaccessible");
  }

  function parseBackup(text,extra){
    const source=text.replace(/^\uFEFF/,"").trim();
    if(!source)throw new Error("La sauvegarde est vide.");
    let data;
    try{data=JSON.parse(source);}
    catch{throw new Error("Le texte JSON est incomplet ou invalide. Vérifie que tu as copié tout le contenu du fichier.");}
    if(extra&&data?.format==="MiWatchList"&&data.version===3){
      extra.names=Array.isArray(data.names)?data.names.filter(n=>typeof n==="string"&&n.trim()):[];
      if(data.preferences?.profile&&typeof data.preferences.profile==="object")extra.profile=normalizePreferences(data.preferences);
    }
    if(!Array.isArray(data) && data && Array.isArray(data.items))data=data.items;
    if(!Array.isArray(data))throw new Error("Ce fichier ne contient pas une liste de titres MiWatchList.");
    const now=new Date().toISOString();
    return data.map((raw,i)=>{
      if(!raw || Object.keys(raw).some(k=>["__proto__","constructor","prototype"].includes(k)) || typeof raw.title!=="string" || !ALL_CATEGORIES.includes(raw.category) ||
         (raw.genres!=null && !Array.isArray(raw.genres)) ||
         (raw.poster!=null && typeof raw.poster!=="string") ||
         (raw.seasonsData!=null && (!Array.isArray(raw.seasonsData) || raw.seasonsData.some(s=>!s || typeof s!=="object")))){
        throw new Error("La fiche n° "+(i+1)+" est incompatible avec MiWatchList.");
      }
      const it={...raw,updatedAt:raw.updatedAt||raw.dateAdded||now};
      if(typeof it.linkOrigin!=="string"||it.linkOrigin.length>1024)delete it.linkOrigin;
      for(const field of ["notes","overview","year","artist","album","author","source","releaseState","videoId"])if(it[field]!=null)it[field]=String(it[field]);
      if(it.extras35!=null)it.extras35=Array.isArray(it.extras35)?it.extras35.filter(x=>x&&typeof x.name==="string"&&typeof x.kind==="string").map(x=>({kind:x.kind,name:x.name,done:!!x.done})):[];
      if(it.externalId!=null && !["string","number"].includes(typeof it.externalId))throw new Error("Identifiant invalide pour la fiche "+(i+1));
      if(!it.dateAdded)it.dateAdded=now;
      if(it.genres)it.genres=it.genres.map(String);
      if(it.seasonsData && it.seasonsData.some(s=>!Number.isFinite(Number(s.total))||Number(s.total)<0))throw new Error("Saison invalide à la fiche "+(i+1));
      it.lists=Array.isArray(it.lists)?[...new Set(it.lists.filter(n=>typeof n==="string"&&n.trim()))]:[];
      if(it.originalPoster!=null&&typeof it.originalPoster!=="string")delete it.originalPoster;
      if(typeof it.title!=="string"||!it.title.trim())throw new Error("Titre manquant à la fiche "+(i+1));
      delete it.id;
      if(!Object.prototype.hasOwnProperty.call(STATUS_LABELS,it.status))it.status="a_voir";
      for(const field of ["totalPages","totalEpisodes","currentPage","episodesWatched","percentComplete","hoursPlayed","userRating","ranking","runtime"]){
        if(it[field]!=null)it[field]=Number.isFinite(Number(it[field]))?Number(it[field]):0;
      }
      if(it.seasonsData)it.seasonsData=it.seasonsData.map((s,i)=>{
        const watched=Number(s.watched??0);
        if(!Number.isSafeInteger(watched)||watched<0||!Number.isSafeInteger(Number(s.total)))throw Error("Saison invalide pour « "+it.title+" ».");
        return {...s,season:Number(s.season)||i+1,name:String(s.name||"Saison "+(i+1)),watched,total:Math.max(watched,Math.trunc(Number(s.total)))};
      });
      if(it.syncId!=null&&!(typeof it.syncId==="string"&&/^new:[a-zA-Z0-9.-]{8,90}$/.test(it.syncId)))delete it.syncId;
      if(it.userRating!=null&&(!Number.isFinite(Number(raw.userRating))||it.userRating<0||it.userRating>10))throw Error("Note hors de 0 à 10 pour « "+it.title+" ». Import interrompu avant modification.");
      if(it.percentComplete!=null&&(!Number.isFinite(Number(raw.percentComplete))||it.percentComplete<0||it.percentComplete>100))throw Error("Pourcentage hors de 0 à 100 pour « "+it.title+" ».");
      for(const field of ["episodesWatched","totalEpisodes","currentPage","totalPages","airedCount"]){
        if(it[field]==null)continue;
        if(!Number.isSafeInteger(Number(raw[field]))||Number(raw[field])<0)throw Error("Compteur invalide pour « "+it.title+" ».");
        it[field]=Number(raw[field]);
      }
      if(it.seasonsData?.length){
        const sum=it.seasonsData.reduce((n,x)=>n+x.watched,0);
        if(it.episodesWatched==null)it.episodesWatched=sum;
        if(it.episodesWatched!==sum&&extra)extra.uncertain=(extra.uncertain||0)+1;
      }
      if(it.playlists)it.playlists=String(it.playlists);
      return it;
    });
  }

  let importing=false;
  function showImportHelp(title,info,technical=""){
    $("importHeading").textContent=title;
    $("importInfo").textContent=info;
    $("importReason").textContent=technical;
    $("importReason").hidden=!technical;
    $("importPaste").disabled=!$("jsonText").value.trim();
    showPopup("importOverlay",technical?"importChoose":"jsonText");
  }

  async function importData(file){
    if(importing)return;
    importing=true;
    const input=$("importFile");
    let phase=file?"read":"parse";
    const indicator=$("importBusy");
    try{
      indicator.textContent=file?"Lecture de la sauvegarde…":"Vérification de la sauvegarde…";
      indicator.hidden=false;
      const text=file?await readBackup(file):$("jsonText").value;
      phase="parse";
      const backup={};
      const copies=parseBackup(text,backup);
      indicator.hidden=true;
      const expected=vault.state.version;
      const operation=await chooseImport(copies,backup);
      if(!operation)return;
      phase="write";
      indicator.textContent="Enregistrement de la bibliothèque…";
      indicator.hidden=false;
      await write({...operation,expected});
      phase="done";
      let notice="Import réussi";
      if(backup.profile&&$("restoreProfile").checked){
        try{applyPreferences(backup.profile);profiles.changed();notice="Titres et profil restaurés";}
        catch{notice="Titres restaurés. Impossible d’enregistrer le profil, vérifie l’espace libre.";}
      }
      $("jsonText").value="";
      hidePopup();
      afterReplace();go("library");
      toast(notice,{duration:5500});
    }catch(err){
      const reason=[err.name && err.name!=="Error"?err.name:"",err.message].filter(Boolean).join(" · ");
      if(phase==="read"){
        showImportHelp("Fichier illisible","La bibliothèque n’a pas été modifiée. Si le fichier est dans iCloud, télécharge une copie sur ton Mac et réessaie. Tu peux aussi coller son contenu ci-dessous.",reason);
      }else if(phase==="parse"){
        showImportHelp("Sauvegarde non reconnue",err.message+" Ta bibliothèque n’a pas été modifiée.");
      }else if(phase==="write"){
        showImportHelp("Enregistrement impossible","Le JSON a bien été lu. Le navigateur n’a pas pu enregistrer les titres. L’import a été annulé. Recharge la page si la bibliothèque a changé ou vérifie l’espace libre.",reason);
      }else{
        toast("Import enregistré. Recharge la page pour actualiser l’affichage.",{duration:9000});
      }
    }finally{
      if(file)input.value="";
      importing=false;
      indicator.hidden=true;
      $("mergeChoice").onclick=$("replaceChoice").onclick=null;
    }
  }

  /* ===================== Settings ===================== */
  function openSettings(n=0){
    preferences(n);
    $("settingsOverlay").removeAttribute("data-edited");
    $("scopeHint").textContent=fbAuth?.email?"Compte · "+fbAuth.email:"Bibliothèque locale sur cet appareil";
    $("hideTabs").checked=localStorage.getItem(ownKey("hideTabs"))==="1";
    $("tmdbKeyInput").value=media.managed("tmdb")?"":settings.tmdbKey;
    $("rawgKeyInput").value=media.managed("rawg")?"":settings.rawgKey;
    $("youtubeKeyInput").value=media.managed("youtube")?"":settings.youtubeKey;
    document.getElementById("firebaseUrlInput").value = settings.firebaseUrl;
    document.getElementById("firebaseApiKeyInput").value = settings.firebaseApiKey;
    $("firebaseUrlInput").disabled=$("firebaseApiKeyInput").disabled=!!fbAuth||!!site;
    if(n!==2)accounts.paint();
    if(cloudSyncInProgress)setSyncStatus("syncing");
    else if(cloudEndpoint() && lastSyncError)setSyncStatus("error",lastSyncError);
    else if(cloudEndpoint() && vault.state.dirty){setSyncStatus("pending");}
    else if(cloudEndpoint() && vault.state.lastSync){
      setSyncStatus("ok");
    } else {
      setSyncStatus("off");
    }
    const box = document.getElementById("categoryCheckboxes");
    box.innerHTML = ALL_CATEGORIES.map(c=>`
      <label class="cat-checkbox-row">
        <input type="checkbox" data-cat="${c}" ${categoryVisibility[c] !== false ? "checked" : ""}>
        ${CAT_LABELS[c]}
      </label>
    `).join("");
    showPopup("settingsOverlay");
    refreshStorageUsage();
  }
  function openBackupSettings(action){
    openSettings();
    $("backupTitle").scrollIntoView({block:"start",behavior:"instant"});
    $(action).focus({preventScroll:true});
  }
  function closeSettings(){hidePopup();}

  function formatBytes(bytes){
    if(bytes < 1024*1024) return (bytes/1024).toFixed(0) + " Ko";
    if(bytes < 1024*1024*1024) return (bytes/1024/1024).toFixed(1) + " Mo";
    return (bytes/1024/1024/1024).toFixed(2) + " Go";
  }
  async function refreshStorageUsage(){
    const field = document.getElementById("storageUsageField");
    if(!navigator.storage || !navigator.storage.estimate){ field.style.display = "none"; return; }
    try{
      const { usage, quota } = await navigator.storage.estimate();
      if(!quota){ field.style.display = "none"; return; }
      const pct = Math.min(100, (usage/quota)*100);
      document.getElementById("storageUsageBar").style.width = pct.toFixed(1) + "%";
      document.getElementById("storageUsageText").textContent =
        `${formatBytes(usage)} utilisés sur ${formatBytes(quota)} disponibles (${pct.toFixed(2)}%)`;
      field.style.display = "block";
    }catch(e){ field.style.display = "none"; }
  }

  /* ===================== Wiring ===================== */
  function init(){
    [document.getElementById("searchCatTabs"), document.getElementById("libraryCatTabs"),
     document.querySelector(".filters-row"), document.getElementById("resumeRow")].forEach(el=>{
      if(el) enableWheelHorizontalScroll(el);
    });

    initUI();
    accounts.start();
    profiles.start();
    $("settingsOverlay").addEventListener("input",event=>{
      if(!event.target.closest("#accountArea")||event.target.closest("#firebaseSetup"))$("settingsOverlay").dataset.edited="1";
    });
    window.miCanReload=()=>{
      if(pendingWrites||cloudSyncInProgress||profiles.busy()||accounts.busy()||importing||editSession||selectionMode||activePopup&&activePopup.id!=="settingsOverlay"){
        toast("Termine l’opération en cours avant la mise à jour.");return false;
      }
      return !(activePopup && activePopup.dataset.edited) || confirm("Recharger sans enregistrer tes changements de réglages ?");
    };
    addEventListener("offline",()=>{
      clearTimeout(cloudSyncTimer);
      if(cloudEndpoint())setSyncStatus("paused");
      toast("Hors connexion · Ta bibliothèque reste disponible.");
    });
    addEventListener("online",()=>{
      document.querySelectorAll("[data-cover-retry]").forEach(node=>{
        if(node.retryImage)node.replaceWith(node.retryImage());
      });
      if(cloudEndpoint()){setSyncStatus("pending");scheduleCloudSync();}
      toast("Connexion rétablie");
    });
    all("#settingsOverlay .field").forEach(linkLabel);
    document.getElementById("newPlaylistBtn").addEventListener("click", ()=>{
      const name = prompt("Nom de la nouvelle playlist :");
      if(!name || !name.trim()) return;
      const val = name.trim();
      if(!playlistNames.includes(val)){
        playlistNames.push(val);
        playlistNames.sort((a,b)=>a.localeCompare(b));
        savePlaylistNames();
      }
      updatePlaylistFilter();
      document.getElementById("filterPlaylist").value = val;
      renderLibrary();
      toast(`Playlist « ${val} » créée`);
    });

    $("settingsBtn").onclick=()=>openSettings();
    document.getElementById("closeSettings").addEventListener("click", closeSettings);
    document.getElementById("saveSettings").addEventListener("click", async ()=>{
      let servicesChanged=false;
      for(const name of ["tmdb","rawg","youtube"]){
        const value=$(name+"KeyInput").value.trim();
        if(media.managed(name)||value===media.access(name))continue;
        media.save(name,value);
        servicesChanged=true;
      }
      const prevEndpoint=cloudEndpoint();
      readCloudFields();
      const newEndpoint=cloudEndpoint();
      const hideTabs=$("hideTabs").checked;
      let categoriesChanged=(localStorage.getItem(ownKey("hideTabs"))==="1")!==hideTabs;
      for(const cb of all("#categoryCheckboxes input")){
        const cat=cb.dataset.cat;
        if(categoryVisibility[cat]!==cb.checked)categoriesChanged=true;
        categoryVisibility[cat]=cb.checked;
      }
      if(categoriesChanged){
        localStorage.setItem(ownKey("categories"),JSON.stringify(categoryVisibility));
        localStorage.setItem(ownKey("hideTabs"),hideTabs?"1":"0");
        profiles.changed();
      }
      closeSettings();
      // Un changement de thème est déjà appliqué. Éviter de recalculer la grille et les suggestions.
      if(categoriesChanged||servicesChanged){
        if(categoriesChanged)applyCategories();
        else taste.reset();
        if(currentView==="home")visitHome();else liveHome.configure();
        renderLibrary();
      }
      toast("Paramètres enregistrés");

      // URL/clé de synchro tout juste renseignées (ou changées) : on lance une réconciliation
      // tout de suite, pour récupérer une bibliothèque déjà présente sur le cloud si besoin.
      if(newEndpoint && newEndpoint !== prevEndpoint){
        await reconcileCloudSync();
      }
    });

    $("syncNowBtn").onclick=async()=>{
      if(!cloudEndpoint())return;
      await Promise.all([profiles.sync(),reconcileCloudSync(true)]);
    };
    $("savePortable").onclick=exportPortable;
    $("profileAccount").onclick=()=>{
      if(draft&&JSON.stringify(draft)!==JSON.stringify(readProfile())&&!confirm("Ouvrir Cloud sans enregistrer tes modifications du profil ?"))return;
      hidePopup();openSettings(2);
    };
    document.getElementById("refreshCloudBtn").addEventListener("click", forceRefreshFromCloud);
    $("recover").onclick=()=>openBackupSettings("importBtn");
    $("backupReminderSettings").onclick=()=>openBackupSettings("saveJson");
    document.getElementById("exportImagesBtn").addEventListener("click", exportDataWithImages);
    document.getElementById("backupReminderDismiss").addEventListener("click", ()=>{
      localStorage.setItem(ownKey("reminder_dismissed"), new Date().toISOString().slice(0,10));
      document.getElementById("backupReminder").style.display = "none";
    });

    document.getElementById("selectModeBtn").addEventListener("click", ()=> toggleSelectionMode());
    document.getElementById("bulkDoneBtn").addEventListener("click", ()=> toggleSelectionMode(true));


    $("importBtn").onclick=()=> $("importFile").click();
    $("importChoose").onclick=()=> $("importFile").click();
    $("importFile").onchange=e=>{
      const file=e.currentTarget.files[0];
      if(file)importData(file);
    };
    $("pasteBackup").onclick=()=>showImportHelp("Coller le JSON","Cette méthode permet de restaurer ta sauvegarde sans passer par le sélecteur de fichiers.");
    $("jsonText").oninput=()=>{$("importPaste").disabled=!$("jsonText").value.trim();};
    $("importPaste").onclick=()=>importData(null);

    window.addEventListener("resize", ()=>{ if(currentView === "stats") renderStats(); });
  }

  // Les dates manuelles suivent les titres. Les calendriers publics sont mis en cache par compte.
  const tracking35=mwTracking({$,items:()=>items,vault,media,settings,write,finish:finishEditor,open:openDetail,
    render:renderLibrary,toast,report,date:displayDate,progress:progressLabel,status:STATUS_LABELS,
    changed:()=>editSession?.changed(),editing:()=>!!(editSession||importing||selectionMode||document.querySelector("dialog[open]"))});
  const agenda=createAgenda({$,ownKey,settings,media,all,mark,go,showPopup,hidePopup,write,renderLibrary,openAdd,openDetail,toast,esc,cover,matches,icons,CAT_LABELS,ALL_CATEGORIES,itemMergeKey,failureMessage,rowsNow:()=>items,view:()=>currentView,popup:()=>activePopup,selecting:()=>selectionMode,busyImport:()=>importing,tracking:tracking35});
  const follow=createFollow({$,rows:()=>items,visible:cat=>categoryVisibility[cat]!==false,
    showHome:()=>!profile.hidden.includes("homeResume"),
    hidden:()=>selectionMode||!["home","library"].includes(currentView)||currentView==="library"&&(libraryTools.active()||listFilter!==null||libraryFilterCat!=="all"||favOnly||$("localQ").value||$("filterStatus").value!=="all"),
    agenda,rank:it=>libraryTools.record(it).modified,progress:progressLabel,pct:progressPercent,cover,esc,labels:CAT_LABELS,
    open:openDetail,advance:connectQuick,icons,seeAll:mode=>{
      if(mode==="week"){agenda.openDay();return;}
      browseList(null,mode);window.scrollTo({top:0,behavior:"instant"});
    }
  });
  document.addEventListener("mw-dates",renderResumeSection);
  const experience35=mwExperience({$,render:renderLibrary,open:openDetail,close:finishEditor,selecting:()=>selectionMode,remove:moveToBin,plan:agenda.add});
  const health35=mwDiagnostic({$,vault,items:()=>items,session:()=>fbAuth,settings,format:formatBytes,endpoint:cloudEndpoint,
    duplicates:()=>libraryTools.duplicates(),date:displayDate,toast});
  const libraryTools=createLibraryTools({$,items:()=>items,fold,keyOf:itemMergeKey,render:renderLibrary,review:()=>archive("twins"),progress:progressPercent});
  const cinema=createCinema({
    request:media.request,key:()=>settings.tmdbKey,managed:()=>media.managed("tmdb"),
    artwork:x=>{
      if(x.banner)return x.banner;
      const original=catalog.find(c=>itemMergeKey(c)===itemMergeKey(x));
      const art=features.find(([id])=>id===original?.key)?.[1];
      return assets[art]||cover(x);
    }
  });
  const taste=createTaste({
    items:()=>items,keyOf:itemMergeKey,fold,recommendations,similar:fetchSimilarFor,redraw:showPicks,
    active:()=>currentView==="home"&&discoverKind==="personal",
    visible:cat=>categoryVisibility[cat]!==false,
    allowed:it=>profile.discovery!=="local"&&((it.source==="tmdb"&&!!settings.tmdbKey)||(it.source==="rawg"&&!!settings.rawgKey)||it.source==="anilist")
  });
  const universal=createUniversal({
    $,items:()=>items,matches,matchKey:r=>titleKey({...r,author:r.author||r.extra?.author,artist:r.artist||r.extra?.artist}),keyOf:itemMergeKey,labels:CAT_LABELS,providers:provider,
    access:cat=>!provider[cat][1]||!!settings[provider[cat][1]],load:searchProvider,local:()=>[...suggestions,...highlights,...catalog],
    row:resultRow,arrow:icons.right,preview,detail:openDetail,add:openAdd,settings:()=>openSettings(1),fold
  });
  const tonight=createTonight({
    $,fold,cover,esc,items:()=>items,
    recommendations,discover:()=>[...suggestions,...highlights,...catalog],
    keyOf:itemMergeKey,category:CAT_LABELS,episodeLimit,
    detailData:x=>cinema.cached(x),fetch:media.request,shared:()=>media.managed("tmdb"),apiKey:()=>settings.tmdbKey,ownKey,
    open:()=>showPopup("tonightOverlay"),
    openKeys:()=>openSettings(media.managed("tmdb")?2:1),openDetail,preview
  });

  function normalizePreferences(data){
    const categories=Object.fromEntries(ALL_CATEGORIES.map(k=>[k,data.categories?.[k]!==false]));
    return {profile:cleanProfile(data.profile),categories,hideTabs:data.hideTabs===true};
  }
  function capturePreferences(){
    return normalizePreferences({profile:readProfile(),categories:categoryVisibility,hideTabs:localStorage.getItem(ownKey("hideTabs"))==="1"});
  }
  function applyPreferences(value){
    const next=normalizePreferences(value);
    const entries=[[profileKey,JSON.stringify(next.profile)],[ownKey("categories"),JSON.stringify(next.categories)],[ownKey("hideTabs"),next.hideTabs?"1":"0"]];
    const original=entries.map(([key])=>[key,localStorage.getItem(key)]);
    try{for(const [key,val] of entries)localStorage.setItem(key,val);}
    catch(error){
      for(const [key,val] of original)val===null?localStorage.removeItem(key):localStorage.setItem(key,val);
      throw error;
    }
    profile=next.profile;
    categoryVisibility=next.categories;
    $("hideTabs").checked=next.hideTabs;
    all("#categoryCheckboxes input").forEach(cb=>cb.checked=categoryVisibility[cb.dataset.cat]);
    applyCategories();applyProfile();renderLibrary();
    if(currentView!=="home")liveHome.configure();
  }
  function readCloudFields(){
    if(site||fbAuth)return settings;
    settings.firebaseUrl=$("firebaseUrlInput").value.trim().replace(/\/+$/,"");
    settings.firebaseApiKey=$("firebaseApiKeyInput").value.trim();
    localStorage.setItem("mw22_firebase_url",settings.firebaseUrl);
    localStorage.setItem("mw22_firebase_apikey",settings.firebaseApiKey);
    return settings;
  }
  const profiles=createProfileSync({
    $,ownKey,endpoint:cloudEndpoint,token:fbEnsureToken,capture:capturePreferences,apply:applyPreferences,toast,
    enabledByDefault:!!site&&![profileKey,ownKey("categories"),ownKey("hideTabs")].some(k=>localStorage.getItem(k)!==null),
    editing:()=>!!(draft||importing||selectionMode||editSession||activePopup?.id==="settingsOverlay"&&activePopup.dataset.edited)
  });
  const accounts=createAccountPanel({
    $,site,session:()=>fbAuth,save:saveFbAuth,ensureToken:fbEnsureToken,authCall,authenticate:fbAuthRequest,
    media,readFields:readCloudFields,reload:()=>location.reload(),toast,profiles,exportPortable,
    hasPending:()=>vault.state.dirty||profiles.dirty()||profiles.busy()||pendingWrites,
    hasLocal:()=>!!items.length,changeTab:preferences,
    servicesChanged:()=>{similarCache35.clear();liveHome.configure();if(activePopup?.id==="addOverlay")resetResults();feedNotice();}
  });
  /* ===================== Boot ===================== */
  prepareVault().then(async()=>{
    items=vault.items;
    try{await recovery35.recover();}catch(e){report(e);}
    syncPlaylistNamesFromItems();
    init();
    renderLibrary();health35.init();
    if(navigator.storage && navigator.storage.persist){
      navigator.storage.persist().catch(()=>{});
    }
    if(cloudEndpoint()){
      reconcileCloudSync(); // en arrière-plan, ne bloque pas l'affichage initial
    }
  }).catch(err=>{
    console.error(err);
    const detail = (err && (err.message || err.name)) ? String(err.message || err.name) : "erreur inconnue";
    document.body.innerHTML = "<p style='color:white;padding:40px;font-family:sans-serif;'>Erreur d'initialisation de la base locale (IndexedDB) : " + escapeHtml(detail) + ".<br>Essaie un autre navigateur, vérifie que le mode privé n'est pas actif, ou ferme les autres onglets de l'application puis recharge la page.</p>";
  });

})();
