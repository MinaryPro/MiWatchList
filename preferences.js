/* Le profil est indépendant de la bibliothèque. Chaque envoi est conditionnel. */
"use strict";
function createProfileSync({$,ownKey,endpoint,token,enabledByDefault,capture,apply,editing,toast}){
  const key=ownKey("profileSync30");
  const read=()=>{
    try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}
  };
  const enabled=()=>!!endpoint()&&(read().on??enabledByDefault);
  const dirty=()=>enabled()&&!!read().dirty;
  const store=changes=>localStorage.setItem(key,JSON.stringify({...read(),...changes}));
  let timer,busy=false,conflict=null,info="";
  const refresh=()=>{
    $("profileToggle").checked=enabled();
    $("profileConflict").hidden=!enabled()||!conflict;
    $("keepCloud").hidden=conflict?.rev==="";
    $("profileState").textContent=!enabled()?"Le profil reste sur cet appareil.":conflict?
      conflict.rev===""?"Le profil a disparu du cloud. Tu peux y envoyer ta copie actuelle.":"Deux versions du profil existent. Choisis celle à garder sur tes appareils.":
      !navigator.onLine?"Hors connexion. Reprise automatique.":info||(dirty()?"Envoi du profil en attente.":"Profil et préférences activés.");
  };
  function queue(ms=900){
    clearTimeout(timer);
    if(enabled()&&navigator.onLine)timer=setTimeout(()=>sync(),ms);
  }
  function changed(){
    if(!enabled())return;
    store({on:true,dirty:true,edit:crypto.randomUUID()});
    info="";refresh();queue();
  }
  function offer(rev){
    if(!conflict)toast("Deux versions de ton profil. Choisis celle à garder dans Réglages → Cloud.",{duration:6000});
    conflict={rev};
  }
  async function sync(choice){
    if(!enabled()||!navigator.onLine){refresh();return;}
    if(busy||editing()){queue(1500);return;}
    if(conflict&&!choice){refresh();return;}
    clearTimeout(timer);
    busy=true;
    const before=read();
    const altered=()=>!enabled()||editing()||read().edit!==before.edit||read().rev!==before.rev;
    const intended=conflict?.rev;
    info="Vérification du profil…";refresh();
    try{
      const url=endpoint().replace(/\/library\.json$/,"/profile.json")+"?auth="+encodeURIComponent(await token());
      const response=await fetch(url,{headers:{"X-Firebase-ETag":"true"},cache:"no-store",signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error();
      const etag=response.headers.get("ETag"),data=await response.json();
      if(altered()){queue();return;}
      if(data&&(data.schema!==1||typeof data.revision!=="string"||!data.revision||!data.profile||typeof data.profile!=="object"))throw Error();
      const rev=data?.revision||"";
      if(choice&&rev!==intended){offer(rev);return;}
      if(!choice&&rev!==(before.rev||"")&&(before.dirty||!data)){offer(rev);return;}
      if(choice==="remote"||(!choice&&data&&rev!==before.rev)){
        if(!data)throw Error();
        apply(data);
        store({on:true,rev,dirty:false});
        info="Profil récupéré.";conflict=null;
      }else if(choice==="local"||before.dirty){
        if(!etag)throw Error();
        const revision=crypto.randomUUID();
        const put=await fetch(url,{method:"PUT",headers:{"Content-Type":"application/json","if-match":etag},
          body:JSON.stringify({schema:1,revision,...capture()}),signal:AbortSignal.timeout(15000)});
        if(put.status===412){conflict=null;queue();info="Le profil distant a changé.";return;}
        if(!put.ok)throw Error();
        conflict=null;
        if(!enabled())return;
        if(read().edit!==before.edit){store({rev:revision});queue();info="Envoi en attente.";return;}
        store({on:true,rev:revision,dirty:false});
        info="Profil synchronisé.";
      }else{
        store({on:true});
        info=data?"Profil à jour.":"Ton prochain changement sera synchronisé.";
      }
    }catch{info="Profil non synchronisé. Vérifie la connexion et les règles Firebase.";}
    finally{busy=false;refresh();}
  }
  $("profileToggle").onchange=()=>{
    const on=$("profileToggle").checked;
    try{
      store({on,edit:crypto.randomUUID(),dirty:on});
      conflict=null;info="";
      if(on)queue(10);else clearTimeout(timer);
    }catch{toast("Impossible de mémoriser ce réglage.");}
    refresh();
  };
  $("keepDevice").onclick=()=>sync("local");
  $("keepCloud").onclick=()=>sync("remote");
  function start(){
    refresh();
    if(enabled()){
      if(read().on===undefined)store({on:true});
      queue(150);
    }
    addEventListener("online",()=>queue(200));
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)queue(500);});
    addEventListener("storage",e=>{if(e.key===key)refresh();});
  }
  return {enabled,dirty,changed,sync,refresh,start,busy:()=>busy};
}
