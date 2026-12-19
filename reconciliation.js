"use strict";
// La clé IndexedDB n’est valable que sur un appareil. La liaison d’origine reste
// utilisable même après correction de la correspondance avec un catalogue.
function mwIdentity(r){
  return r.syncId||r.linkOrigin||JSON.stringify([r.category,r.source,r.externalId!=null?String(r.externalId):[r.dateAdded,r.title]]);
}
function mwMergePlan(local,remote,base,localNames,remoteNames){
  function index(rows){
    const map=new Map();
    const linked=new Set(rows.filter(r=>r.linkOrigin).map(mwIdentity));
    for(const row of rows){
      const identity=mwIdentity(row);
      const k=!row.linkOrigin&&!row.syncId&&linked.has(identity)?"separate:"+identity:identity;
      if(map.has(k))throw Error("Deux fiches partagent le même identifiant. Vérifie les doublons avant la fusion.");
      map.set(k,row);
    }
    return map;
  }
  const clean=x=>{
    if(x==null||x==="")return null;
    if(Array.isArray(x))return x.length?x.map(clean):null;
    if(typeof x!=="object")return x;
    return Object.fromEntries(Object.keys(x).sort().map(k=>[k,clean(x[k])]).filter(([,v])=>v!=null));
  };
  const eq=(x,y)=>x===y||JSON.stringify(clean(x))===JSON.stringify(clean(y));
  const A=index(local),B=index(remote),C=index(base?.items||[]);
  const groups={
    "Suivi":["status","episodesWatched","percentComplete","hoursPlayed","currentPage","seasonsData","totalEpisodes","totalSeasons","totalPages","releaseState","airedCount"],
    "Source":["source","externalId","linkOrigin"],
    "Affiche":["poster","originalPoster"],
    "Note":["userRating"],"Notes personnelles":["notes"],"Listes":["lists"],"Favori":["favorite"],
    "Dates":["calendarDates"],"Titre":["title"],"Compléments":["extras35"],"Genres":["genres"],"Résumé":["overview"],"Durée":["runtime"]
  };
  const fields=new Set(["id","dateAdded","updatedAt"]);
  const conflicts=[],result=new Map();
  let added=0,removed=0,combined=0;
  const pick=(x,f)=>Object.fromEntries(f.map(k=>[k,x?.[k]]));
  const describe=(obj,group)=>{
    if(!obj)return "Fiche supprimée";
    const text=Object.entries(obj).map(([k,v])=>{
      if(v==null||v==="")return "";
      if(k==="poster"||k==="originalPoster")return String(v).startsWith("data:")?"Image personnelle":String(v);
      if(k==="seasonsData")return v.map(s=>"S"+s.season+" · "+s.watched+"/"+s.total).join("  ");
      if(k==="status")return ({a_voir:"À voir",en_cours:"En cours",a_jour:"À jour",termine:"Terminé",pause:"En pause",abandonne:"Abandonné"})[v]||v;
      if(k==="episodesWatched")return v+" ép. vus";
      if(k==="percentComplete")return v+" %";
      if(k==="currentPage")return "Page "+v;
      if(k==="hoursPlayed")return v+" h";
      if(k==="totalEpisodes")return v+" ép. prévus";
      if(typeof v==="boolean")return v?"Oui":"Non";
      return typeof v==="object"?JSON.stringify(v):String(v);
    }).filter(Boolean).join(" · ");
    return text||"Vide";
  };
  for(const key of new Set([...A.keys(),...B.keys()])){
    const a=A.get(key),b=B.get(key),c=C.get(key);
    if(!a||!b){
      const row=a||b;
      if(!c){result.set(key,row);if(!a)added++;continue;}
      const data=x=>Object.fromEntries(Object.entries(x).filter(([k])=>!fields.has(k)));
      if(eq(data(row),data(c))){removed++;continue;}
      const summary=r=>r?"Conserver · "+describe(pick(r,["status","episodesWatched","userRating","notes"])):"Supprimer";
      conflicts.push({title:row.title,group:"Suppression ou modification",a:summary(a),b:summary(b),apply:useCloud=>{
        const chosen=useCloud?b:a;
        if(chosen)result.set(key,chosen);else result.delete(key);
      }});
      continue;
    }
    const row={...a};
    result.set(key,row);
    const remaining=new Set([...Object.keys(a),...Object.keys(b),...Object.keys(c||{})].filter(k=>!fields.has(k)));
    const sets=Object.entries(groups);
    for(const [,keys] of sets)for(const k of keys)remaining.delete(k);
    for(const k of remaining)sets.push([k,[k]]);
    let mixed=false;
    for(const [group,keys] of sets){
      const l=pick(a,keys),r=pick(b,keys),old=pick(c,keys);
      if(eq(l,r)||c&&eq(r,old))continue;
      if(c&&eq(l,old)){
        for(const k of keys)row[k]=r[k];
        mixed=true;
      }else if(group==="Listes"&&c){
        const left=a.lists||[],right=b.lists||[];
        row.lists=[...new Set([...left,...right])].filter(s=>!c.lists?.includes(s)||left.includes(s)&&right.includes(s));
        mixed=true;
      }else{
        conflicts.push({title:a.title,group,a:describe(l),b:describe(r),apply:useCloud=>{
          for(const k of keys)row[k]=(useCloud?r:l)[k];
        }});
      }
    }
    if(mixed)combined++;
    if(Date.parse(b.updatedAt)>Date.parse(a.updatedAt))row.updatedAt=b.updatedAt;
  }
  const common=base?.names||[];
  const names=[...new Set([...localNames,...remoteNames])].filter(n=>!common.includes(n)||localNames.includes(n)&&remoteNames.includes(n));
  return {added,removed,combined,conflicts,names,rows:()=>Array.from(result.values())};
}
async function mwConfirmMerge(plan,hasBase){
  const plural=(n,label,many=label+"s")=>n?n+" "+(n>1?many:label):"";
  const summary=[plural(plan.added,"ajout"),plural(plan.combined,"mise à jour","mises à jour"),plural(plan.removed,"suppression")].filter(Boolean).join(" · ");
  const note=hasBase?"Les modifications compatibles sont réunies.":"Première comparaison sans copie commune. Les titres présents d’un seul côté sont conservés.";
  if(!plan.conflicts.length)return confirm("Fusionner les deux bibliothèques ?\n"+summary+"\n"+note+"\nUne copie locale sera créée avant la fusion.");
  const d=document.createElement("dialog");d.className="sheet35";d.id="cloudCompare";
  const add=(parent,tag,text)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
  add(d,"h2","Comparer les modifications");
  if(summary)add(d,"p",summary);
  add(d,"p",note);
  add(d,"p","Choisis une valeur pour chaque différence. Annuler laisse les deux bibliothèques intactes.");
  const body=add(d,"div","");body.className="choices35";
  const controls=plan.conflicts.map((f,i)=>{
    const line=add(body,"fieldset","");
    add(line,"legend",f.title+" · "+f.group);
    return [f.a,f.b].map((s,j)=>{
      const label=add(line,"label",""),button=add(label,"input","");
      button.type="radio";button.name="field"+i;
      add(label,"b",j?"Cloud":"Cet appareil");
      add(label,"span",s);
      return button;
    });
  });
  const actions=add(d,"div","");actions.className="actions35";
  const cancel=add(actions,"button","Annuler"),ok=add(actions,"button","Fusionner");
  cancel.className="btn";ok.className="btn btn-primary";ok.disabled=true;
  cancel.onclick=()=>d.close();
  d.onchange=()=>{ok.disabled=controls.some(pair=>!pair.some(b=>b.checked));};
  ok.onclick=()=>{
    controls.forEach((pair,i)=>plan.conflicts[i].apply(pair[1].checked));
    d.close("save");
  };
  document.body.append(d);
  return new Promise(resolve=>{d.onclose=()=>{d.remove();resolve(d.returnValue==="save");};d.showModal();});
}
