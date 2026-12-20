"use strict";
// Seulement des catégories d’erreurs et des horodatages. Aucune URL ni donnée de fiche dans le journal.
const mwServiceLog=new Map();
async function mwMeasureService(request,url,options){
  const u=new URL(url,location.href);
  const name=({"api.themoviedb.org":"TMDB","graphql.anilist.co":"AniList","api.rawg.io":"RAWG","openlibrary.org":"Open Library","www.googleapis.com":u.pathname.includes("/books/")?"Google Books":"YouTube"})[u.hostname];
  const mark=label=>{if(name)mwServiceLog.set(name,{label,at:Date.now()});};
  try{
    const response=await request(url,options);
    mark(response.ok?"Réponse reçue":"HTTP "+response.status);
    return response;
  }catch(e){if(!options?.signal?.aborted||options?.signal.reason?.name==="TimeoutError")mark("Indisponible");throw e;}
}
// Seuls ces libellés fixes peuvent sortir du classificateur. Un message brut
// peut contenir un chemin privé, une clé de données ou un extrait de fiche.
function mwUploadReason(error){
  if(typeof error!=="string")return "";
  const message=error.slice(0,2048);
  const causes=[
    [/too (large|big)|exceeds.*(size|bytes)|maximum.*size/i,"Taille maximale dépassée"],
    [/invalid (key|child|path)|keys? must|invalid characters?/i,"Clé ou chemin invalide"],
    [/too deep|maximum depth|path.*too long/i,"Chemin trop long ou trop profond"],
    [/if-match|etag/i,"Condition de version (ETag)"],
    [/parameter|print=silent/i,"Paramètre de requête refusé"],
    [/missing data|no data|empty body/i,"Données absentes"],
    [/parse|invalid json|malformed json/i,"Données JSON illisibles"],
    [/server value/i,"Valeur serveur non reconnue"]
  ];
  return causes.find(([pattern])=>pattern.test(message))?.[1]||"";
}
function mwDiagnostic({$,vault,items,session,settings,format,endpoint,duplicates,date,toast}){
  let generation=0;
  const journal=[];
  let lastUpload=null;
  function upload(status,body,reason){
    lastUpload={status,at:Date.now(),reason,bytes:null};
    if(body){
      try{lastUpload.bytes=new Blob([body]).size;}catch{}
    }
    if($("diag35").open)showUpload();
  }
  function showUpload(){
    const area=$("uploadReport");
    if(!lastUpload){
      area.textContent="Aucun envoi de bibliothèque observé depuis l’ouverture. Une lecture seule ne déclenche pas d’envoi.";
      $("copyUpload").hidden=true;
      return;
    }
    const {status,at,reason,bytes}=lastUpload;
    const ok=status>=200&&status<300;
    const detail=reason||(status===412?"Version distante modifiée":ok?"Envoi accepté":"Motif non identifié");
    area.textContent=[
      "MiWatchList "+$("appVersion").textContent+" · "+$("appMode").textContent,
      "Dernier envoi de bibliothèque · "+new Date(at).toISOString(),
      "PUT · "+(status?"HTTP "+status:"Sans réponse HTTP"),
      detail,
      ...(bytes===null?[]:["Taille JSON · "+bytes+" octets"])
    ].join("\n");
    $("copyUpload").hidden=false;
  }
  async function copyUpload(){
    const area=$("uploadReport");
    try{
      await navigator.clipboard.writeText(area.textContent);
      toast("Diagnostic d’envoi copié");
    }catch{
      const range=document.createRange(),selection=window.getSelection();
      range.selectNodeContents(area);
      selection?.removeAllRanges();selection?.addRange(range);
      toast("Sélectionne le résumé puis touche Copier.");
    }
  }
  function issue(label){
    journal.unshift({label,at:Date.now()});journal.splice(6);
  }
  async function check(){
    const token=++generation;
    const body=$("diagReport"),list=items(),state=vault.state;
    showUpload();
    body.replaceChildren();
    function line(title,value,alert=false){
      const row=document.createElement("div"),k=document.createElement("span"),v=document.createElement("strong");
      if(alert)row.className="warn35";
      k.textContent=title;v.textContent=value;row.append(k,v);body.append(row);return v;
    }
    function section(s){const h=document.createElement("h4");h.textContent=s;body.append(h);}
    section("Sur cet appareil");
    line("Titres",list.length.toLocaleString("fr-FR"));
    line("Copies de sauvegarde",vault.history().length+" / 7");
    line("Dernier échange",endpoint()?(state.syncedAt||state.lastSync?date(state.syncedAt||state.lastSync):"En attente"):"Mode local");
    if(endpoint())line("Modifications locales",state.dirty?"À synchroniser":"Aucun envoi en attente",state.dirty);
    const invalid=list.filter(x=>!String(x.title||"").trim()||x.userRating<0||x.userRating>10||x.percentComplete>100||x.percentComplete<0||x.episodesWatched<0||x.currentPage<0||x.totalPages>0&&x.currentPage>x.totalPages||x.totalEpisodes>0&&x.episodesWatched>x.totalEpisodes||x.seasonsData?.length&&(x.seasonsData.some(s=>s.watched<0||s.watched>s.total)||x.seasonsData.reduce((n,s)=>n+s.watched,0)!==(x.episodesWatched||0)));
    line("Compteurs ou titres à vérifier",invalid.length,!!invalid.length);
    if(invalid.length){const p=document.createElement("p");p.textContent=invalid.slice(0,8).map(x=>x.title).join(" · ")+(invalid.length>8?"…":"");body.append(p);}
    const twins=duplicates().size;
    line("Fiches potentiellement en double",twins,!!twins);
    const store=line("Stockage du site","Calcul…"),cache=line("Cache de l’application","Calcul…");
    section("Dernières réponses dans cet onglet");
    for(const [name,key] of [["TMDB","tmdbKey"],["AniList"],["YouTube","youtubeKey"],["RAWG","rawgKey"],["Google Books"],["Open Library"]]){
      const hit=mwServiceLog.get(name);
      const off=key&&!settings[key];
      line(name,off?"Non configuré":hit?hit.label+" · "+new Date(hit.at).toLocaleTimeString("fr-FR"):"Pas encore sollicité",!off&&hit&&hit.label!=="Réponse reçue");
    }
    section("Incidents récents");
    if(!journal.length)line("Cet onglet","Aucun incident enregistré");
    for(const v of journal)line(new Date(v.at).toLocaleTimeString("fr-FR"),v.label,true);
    const canExport=!!endpoint()&&/^[a-zA-Z0-9_-]{1,128}$/.test(session()?.uid);
    $("rules35").hidden=$("rulesHelp35").hidden=!canExport;
    try{
      const data=await navigator.storage.estimate();
      store.textContent=Number.isFinite(data.usage)?format(data.usage):"Non mesuré";
    }catch{store.textContent="Non mesuré";}
    try{
      const scope=(await navigator.serviceWorker.getRegistration())?.scope;
      if(!scope)throw Error();
      const names=(await caches.keys()).filter(n=>n.startsWith("miwatchlist:"+scope+":"));
      let size=0,count=0;
      for(const name of names){
        const c=await caches.open(name),keys=await c.keys();
        for(let i=0;i<keys.length;i+=6){
          if(token!==generation||!$("diag35").open)return;
          await Promise.all(keys.slice(i,i+6).map(async k=>{
            const r=await c.match(k);if(r){const blob=await r.blob();size+=blob.size;count++;}
          }));
        }
      }
      cache.textContent=count+" fichiers · "+format(size);
    }catch{cache.textContent="Indisponible";}
  }
  function rules(){
    const uid=session()?.uid;
    if(!endpoint()||!/^[a-zA-Z0-9_-]{1,128}$/.test(uid||""))return;
    if(!confirm("Exporter les règles pour le compte connecté ? Elles excluront les autres comptes de cette base uniquement après publication manuelle dans Firebase."))return;
    const data={
  "rules": {
    ".read": false,
    ".write": false,
    "users": {
      "$uid": {
        "library": {
          ".read": "auth != null && auth.uid === $uid",
          ".write": "auth != null && auth.uid === $uid && newData.exists()",
          ".validate": "newData.hasChild('lastModified')",
          "lastModified": { ".validate": "newData.isString() && newData.val().length <= 40" },
          "items": { ".validate": "newData.hasChildren()", "$index": { ".validate": "newData.hasChildren(['title','category']) && newData.child('title').isString() && newData.child('category').isString()" } },
          "names": { ".validate": "newData.hasChildren()", "$index": { ".validate": "newData.isString()" } },
          "$other": { ".validate": false }
        },
        "profile": {
          ".read": "auth != null && auth.uid === $uid",
          ".write": "auth != null && auth.uid === $uid && newData.exists()",
          ".validate": "newData.hasChildren(['schema','revision','profile','categories','hideTabs']) && newData.child('schema').val() == 1",
          "schema": { ".validate": "newData.isNumber()" },
          "revision": { ".validate": "newData.isString() && newData.val().length <= 64 && newData.val().length > 0" },
          "hideTabs": { ".validate": "newData.isBoolean()" },
          "categories": { ".validate": "newData.hasChildren()", "$category": { ".validate": "newData.isBoolean()" } },
          "profile": {
            ".validate": "newData.hasChildren(['name','theme','avatar','order'])",
            "photo": { ".validate": "newData.isString() && newData.val().length <= 180000" },
            "name": { ".validate": "newData.isString() && newData.val().length <= 32" },
            "order": { "$index": { ".validate": "newData.isString() && newData.val().length <= 36" } },
            "hidden": { "$index": { ".validate": "newData.isString() && newData.val().length <= 36" } },
            "$other": { ".validate": "newData.isString() && newData.val().length <= 32" }
          },
          "$other": { ".validate": false }
        }
      }
    },
    "mwPrivateQuota": { ".read": false, ".write": false }
  }
}
;
    for(const name of ["library","profile"]){
      const branch=data.rules.users.$uid[name];
      for(const k of [".read",".write"])branch[k]+=" && auth.uid === '"+uid+"'";
    }
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    a.download="MiWatchList-regles-privees.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    toast("Règles exportées. Garde ce fichier hors de GitHub.");
  }
  function init(){
    $("diag35").ontoggle=()=>{if($("diag35").open)check();};
    $("copyUpload").onclick=copyUpload;
    $("check35").onclick=check;$("rules35").onclick=rules;
    window.addEventListener("error",()=>issue("Erreur de l’application"));
    window.addEventListener("unhandledrejection",()=>issue("Opération interrompue"));
  }
  return {init,issue,upload};
}
