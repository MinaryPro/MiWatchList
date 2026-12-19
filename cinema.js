"use strict";
// Aucun secret ni donnée de suivi dans le cache des fiches. Limité à cet onglet.
function createCinema({request,key,managed,artwork}){
  const rows=new Map(),pending=new Map();
  const idOf=x=>x.source+":"+x.category+":"+x.externalId;
  const list=a=>Array.isArray(a)?a:[];
  const clean=(v,n=90)=>typeof v==="string"?v.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,n):"";
  const picture=(p,w)=>typeof p==="string"&&/^\/[\w.-]+$/.test(p)?"https://image.tmdb.org/t/p/"+w+p:"";
  const animeImage=p=>typeof p==="string"&&/^https:\/\/(?:s4|s3|s|cdn)\.anilist\.co\/[\w./-]+$/.test(p)?p:"";
  const canRead=x=>/^\d+$/.test(x.externalId)&&(x.source==="anilist"&&x.category==="anime"||
    x.source==="tmdb"&&["film","serie"].includes(x.category)&&key()&&!managed());
  function cached(x){
    const row=rows.get(idOf(x));
    return row&&Date.now()-row.time<3600000?row.data:null;
  }
  async function obtain(x){
    const current=cached(x);
    if(current)return current;
    if(!canRead(x)||!navigator.onLine)return null;
    const k=idOf(x);
    if(pending.has(k))return pending.get(k);
    const task=(async()=>{
      const options={cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(10500)};
      let data;
      if(x.source==="anilist"){
        const query='query Fiche($id:Int){Media(id:$id,type:ANIME){id bannerImage trailer{site id} studios(isMain:true){nodes{name}} staff(perPage:20){edges{role node{name{full}}}} characters(sort:ROLE,perPage:8){edges{node{name{full} image{medium}} voiceActors(language:JAPANESE){name{full}}}}}}';
        const res=await request("https://graphql.anilist.co",{...options,method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query,variables:{id:Number(x.externalId)}})});
        if(!res.ok)return null;
        data=(await res.json()).data?.Media;
      }else{
        const type=x.category==="serie"?"tv":"movie";
        const url=new URL("https://api.themoviedb.org/3/"+type+"/"+x.externalId);
        url.search=new URLSearchParams({language:"fr-FR",api_key:key(),include_video_language:"fr,en,null",
          append_to_response:"videos,"+(type==="tv"?"aggregate_credits":"credits")+",watch/providers"});
        const res=await request(url.href,options);
        if(!res.ok)return null;
        data=await res.json();
      }
      if(!data||Number(data.id)!==Number(x.externalId))return null;
      if(rows.size>=40)rows.delete(rows.keys().next().value);
      rows.set(k,{time:Date.now(),data});
      return data;
    })().catch(()=>null).finally(()=>pending.delete(k));
    pending.set(k,task);
    return task;
  }
  function unpack(x,d){
    const videoID=v=>typeof v==="string"&&/^[\w-]{11}$/.test(v);
    if(x.source==="anilist"){
      const directors=list(d.staff?.edges).filter(e=>e?.role==="Director").map(e=>e.node?.name?.full);
      return {
        poster:animeImage(d.bannerImage),label:directors.length?"Réalisation":"Studio",
        people:directors.length?directors:list(d.studios?.nodes).map(s=>s.name),
        trailer:d.trailer?.site==="youtube"&&videoID(d.trailer.id)?d.trailer.id:null,
        heading:"Personnages et voix japonaises",
        cast:list(d.characters?.edges).map(e=>[e.node?.name?.full,e.voiceActors?.[0]?.name?.full,animeImage(e.node?.image?.medium)])
      };
    }
    const tv=x.category==="serie",crew=d.aggregate_credits||d.credits;
    const videoRank=v=>(v.type==="Trailer"?20:0)+(v.iso_639_1==="fr"?8:v.iso_639_1==="en"?4:0)+(v.official?2:0);
    const video=list(d.videos?.results).filter(v=>v?.site==="YouTube"&&videoID(v.key)&&["Trailer","Teaser"].includes(v.type))
      .sort((a,b)=>videoRank(b)-videoRank(a))[0];
    return {poster:picture(d.backdrop_path,"w1280"),label:tv?"Création":"Réalisation",
      people:(tv?list(d.created_by):list(crew?.crew).filter(p=>p.job==="Director")).map(p=>p.name),
      trailer:video?.key,teaser:video?.type==="Teaser",language:video?.iso_639_1,
      heading:"Distribution",cast:list(crew?.cast).slice(0,10).map(p=>[p.name,p.character||p.roles?.[0]?.character,picture(p.profile_path,"w185")])};
  }
  const el=(tag,cls,text="")=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
  function show(modal,x){
    const screen=["film","serie","anime"].includes(x.category);
    modal.classList.toggle("cinematic",screen);
    if(!screen)return;
    const body=modal.querySelector(".modal-body"),poster=modal.querySelector(".modal-poster");
    const stage=el("div","filmStage"),info=el("div","filmInfo"),tools=el("div","filmTools");
    const top=modal.querySelector(".modal-top");
    if(top){
      info.append(...top.firstElementChild.children);
      tools.append(...top.lastElementChild.children);
      top.remove();
    }else{
      info.append(body.querySelector("h2"),body.querySelector(".meta"));
      tools.append(body.querySelector(".close-x"));
    }
    stage.append(poster,info,tools);
    modal.prepend(stage);
    let background="";
    function display(src){
      if(!src||src===background)return;
      background=src;
      const img=new Image();
      img.alt="";img.className="filmArt";img.decoding="async";
      img.onload=()=>{
        if(!stage.isConnected||background!==src)return;
        stage.querySelector(".filmArt")?.remove();
        stage.prepend(img);
      };
      img.src=src;
    }
    display(artwork(x));
    if(!canRead(x))return;
    const extra=el("div","filmFacts");
    extra.hidden=true;body.prepend(extra);
    const load=async()=>{
      if(!stage.isConnected||!modal.closest(".open"))return;
      const d=await obtain(x);
      if(!d||!stage.isConnected||!modal.closest(".open"))return;
      const data=unpack(x,d);
      display(data.poster);
      const people=data.people.map(v=>clean(v)).filter(Boolean).slice(0,3);
      if(people.length)info.append(el("div","filmPeople",data.label+" · "+people.join(", ")));
      if(data.trailer){
        const link=el("a","filmPlay",(data.teaser?"Teaser":"Bande-annonce")+(["fr","en"].includes(data.language)?" · "+data.language.toUpperCase():""));
        link.href="https://www.youtube.com/watch?v="+data.trailer;
        link.target="_blank";link.rel="noopener noreferrer";link.title="Ouvrir sur YouTube";
        link.setAttribute("aria-label",link.textContent+" sur YouTube (nouvel onglet)");
        info.append(link);
      }
      const peopleRows=data.cast.filter(p=>clean(p[0]));
      if(peopleRows.length){
        const details=document.createElement("details"),strip=el("div","filmStrip");
        const summary=document.createElement("summary");
        summary.append(el("strong","",data.heading),el("span","",peopleRows.slice(0,3).map(p=>clean(p[0])).join(", ")));
        details.append(summary,strip);
        strip.tabIndex=0;strip.setAttribute("aria-label",data.heading);strip.setAttribute("role","region");
        details.addEventListener("toggle",()=>{
          if(!details.open||strip.childElementCount)return;
          for(const [name,role,url] of peopleRows){
            const actor=el("div","filmActor"),photo=el("span","",clean(name,1));
            if(url){
              const img=new Image();img.alt="";img.loading="lazy";img.decoding="async";
              img.onerror=()=>img.remove();img.src=url;photo.append(img);
            }
            actor.append(photo,el("b","",clean(name)),el("small","",clean(role)));strip.append(actor);
          }
        });
        extra.append(details);extra.hidden=false;
      }
    };
    setTimeout(()=>load().catch(()=>{}),cached(x)?0:155);
  }
  return {show,cached,obtain,canRead};
}
