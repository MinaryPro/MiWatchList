/* IndexedDB. Aucun changement de version ni d’écriture dans la base historique. */
function createVault(profile){
  "use strict";
  let db, chain=Promise.resolve();
  const api={items:[],bin:[],state:null,open,write,history,readSnapshot,readBase:()=>result(db.transaction("metadata").objectStore("metadata").get("syncBase")),legacy};
  function result(req){
    return new Promise((ok,fail)=>{
      req.onsuccess=()=>ok(req.result);
      req.onerror=()=>fail(req.error);
    });
  }
  async function legacy(){
    const req=indexedDB.open("bobine_db");
    let absent=false;
    req.onupgradeneeded=()=>{absent=true;req.transaction.abort();};
    try{
      const old=await result(req);
      try{
        return old.objectStoreNames.contains("items") ?
          await result(old.transaction("items").objectStore("items").getAll()) : [];
      }finally{old.close();}
    }catch(error){if(!absent)throw error;return [];}
  }
  async function open(){
    const request=indexedDB.open("miwatchlist_22_"+profile,1);
    request.onupgradeneeded=()=>{
      const store=request.result;
      store.createObjectStore("items",{keyPath:"id",autoIncrement:true});
      store.createObjectStore("trash",{keyPath:"id"});
      store.createObjectStore("saved",{keyPath:"id"});
      store.createObjectStore("metadata");
    };
    db=await result(request);
    db.onversionchange=()=>db.close();
    const tx=db.transaction(["items","trash","metadata"]);
    const [active,trash,state]=await Promise.all([
      result(tx.objectStore("items").getAll()),result(tx.objectStore("trash").getAll()),
      result(tx.objectStore("metadata").get("state"))
    ]);
    api.items=active;
    api.bin=trash;
    api.state=state || {version:0,names:[],history:[],lastDay:"",dirty:false,lastSync:""};
  }
  function history(){return api.state.history;}
  function readSnapshot(id){return result(db.transaction("saved").objectStore("saved").get(id));}
  function write(operation){
    const task=chain.then(()=>commit(operation));
    chain=task.catch(()=>{});
    return task;
  }
  function commit({put=[],remove=[],forget=[],replace,names,reason,manual=false,remote=false,
                   syncStamp,syncBase,expected,init=false,drop,guard}){
    return new Promise((resolve,reject)=>{
      const state=api.state;
      const changed=!!(put.length || remove.length || replace || names);
      const next={...state,version:state.version+1};
      const now=new Date();
      const stamp=now.toISOString(), day=now.toDateString();
      const tx=db.transaction(["items","trash","saved","metadata"],"readwrite");
      const store=tx.objectStore("items"), trash=tx.objectStore("trash");
      const saved=tx.objectStore("saved"), meta=tx.objectStore("metadata");
      let failure;
      const rows=(replace||put).map(row=>{
        const copy={...row};
        if(replace) delete copy.id;
        else copy.updatedAt=stamp;
        return copy;
      });
      const singleIndex=put.length===1&&put[0].id!=null?api.items.findIndex(r=>r.id===put[0].id):-1;
      const keep=new Set(forget);
      let deleted=[];
      tx.oncomplete=()=>{
        if(replace)api.items=rows;
        else if(put.length===1&&!remove.length){
          const copy=api.items.slice();
          if(singleIndex<0)copy.push(rows[0]);else copy[singleIndex]=rows[0];
          api.items=copy;
        }else if(put.length||remove.length){
          const map=new Map(api.items.map(it=>[it.id,it]));
          remove.forEach(id=>map.delete(id));
          rows.forEach(it=>map.set(it.id,it));
          api.items=Array.from(map.values());
        }
        api.bin=api.bin.filter(row=>!keep.has(row.id)).concat(deleted);
        api.state=next;
        resolve(rows);
      };
      tx.onabort=()=>reject(failure||tx.error||new Error("Écriture interrompue"));
      tx.onerror=e=>{if(!failure)failure=e.target.error;};
      const check=meta.get("state");
      check.onsuccess=()=>{
        try{
          if((check.result?.version||0)!==state.version || (expected!=null && expected!==state.version)){
            throw new Error("La collection a changé. Recharge la page avant de continuer.");
          }
          if(guard)guard(api.items);
          if(drop!=null){
            saved.delete(drop);
            next.history=state.history.filter(h=>h.id!==drop);
          }
          const snapshot=manual || (!init && changed && (api.items.length||state.names.length) && (reason || state.lastDay!==day));
          if(snapshot){
            const entry={id:next.version,time:stamp,count:api.items.length,
                         label:reason || "Sauvegarde quotidienne"};
            saved.add({...entry,items:api.items,names:state.names});
            const log=[entry,...state.history];
            log.slice(7).forEach(h=>saved.delete(h.id));
            next.history=log.slice(0,7);
            next.lastDay=day;
          }
          if(replace)store.clear();
          const existing=put.length>1?new Set(api.items.map(it=>it.id)):null;
          for(const row of rows){
            if(row.id!=null&&(existing?!existing.has(row.id):singleIndex<0))throw new Error("Cette fiche n’existe plus.");
            const r=row.id==null?store.add(row):store.put(row);
            r.onsuccess=()=>{row.id=r.result;};
          }
          if(remove.length){
            const ids=new Set(remove);
            deleted=api.items.filter(i=>ids.has(i.id)).map(it=>({...it,deletedAt:stamp}));
            for(const it of deleted){trash.put(it);store.delete(it.id);}
          }
          forget.forEach(id=>trash.delete(id));
          if(changed){
            next.dirty=!remote;
            let source=replace||rows;
            if(!replace&&names){
              const retired=new Set(remove.concat(rows.map(row=>row.id)));
              source=api.items.filter(it=>!retired.has(it.id)).concat(rows);
            }
            next.names=Array.from(new Set([...(names||state.names),...source.flatMap(it=>it.lists||[])]));
          }
          if(syncStamp!=null){next.lastSync=syncStamp;next.dirty=false;}
          if(syncStamp!=null){
            meta.put(syncBase||{stamp:syncStamp,items:replace||api.items,names:next.names},"syncBase");
            next.baseStamp=syncStamp;
            next.syncedAt=stamp;
          }
          meta.put(next,"state");
        }catch(error){
          failure=error;
          tx.abort();
        }
      };
    });
  }
  return api;
}

// Brouillon de secours en cas d’interruption de la transaction pendant la fermeture.
function createRecovery35({key,read,write,getRows}){
  let pending=null;
  function stash(){
    if(!pending)return;
    try{
      const data=JSON.stringify(pending);
      if(data.length<1200000)localStorage.setItem(key,data);
    }catch{}
  }
  function begin(row){
    const token=crypto.randomUUID?.()||Date.now()+"-"+Math.random();
    pending={row,token,time:Date.now()};
    if(document.hidden)stash();
    return token;
  }
  function done(token){
    if(pending?.token===token)pending=null;
    try{
      if(JSON.parse(localStorage.getItem(key))?.token===token)localStorage.removeItem(key);
    }catch{}
  }
  function discard(){if(pending)done(pending.token);}
  async function recover(){
    let data;
    try{data=JSON.parse(localStorage.getItem(key));}catch{return;}
    if(!data?.row||!data.token)return;
    const live=getRows().find(x=>x.id===data.row.id&&mwIdentity(x)===mwIdentity(data.row));
    if(!live||Date.now()-data.time>7*86400000){done(data.token);return;}
    const same=(a,b)=>JSON.stringify({...a,updatedAt:null})===JSON.stringify({...b,updatedAt:null});
    if(same(live,data.row)){done(data.token);return;}
    let row;
    try{[row]=read(JSON.stringify([data.row]));}catch{done(data.token);return;}
    if(confirm("La dernière sauvegarde de « "+live.title+" » a été interrompue. Restaurer le brouillon du "+new Date(data.time).toLocaleString("fr-FR")+" ? Une copie de la version actuelle sera conservée. Annuler écarte le brouillon.")){
      await write({put:[{...row,id:live.id}],reason:"Avant récupération du brouillon",guard:rows=>{
        if(!rows.includes(live))throw Error("La fiche a changé. Recharge avant de récupérer le brouillon.");
      }});
    }
    done(data.token);
  }
  return {begin,done,stash,recover,discard};
}
