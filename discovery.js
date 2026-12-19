"use strict";
/* Flux publics de l’accueil. Les notes et favoris ne quittent pas le navigateur. */
function createDiscovery({fetch,catalog,features,fold,keyOf,readKey,items,mode,onChange,onStatus}){
  const categories=["film","serie","anime"];
  const fallback=features.map(([id,art])=>({...catalog.find(r=>r.key===id),art}));
  const genres={12:"Aventure",14:"Fantastique",16:"Animation",18:"Drame",27:"Horreur",28:"Action",35:"Comédie",36:"Histoire",37:"Western",53:"Thriller",80:"Policier",99:"Documentaire",878:"Science-fiction",9648:"Mystère",10402:"Musique",10749:"Romance",10751:"Famille",10752:"Guerre",10759:"Action",10762:"Jeunesse",10763:"Actualités",10764:"Téléréalité",10765:"Science-fiction",10766:"Feuilleton",10767:"Talk-show",10768:"Guerre",10770:"Téléfilm"};
  const fr={Adventure:"Aventure",Comedy:"Comédie",Drama:"Drame",Fantasy:"Fantastique",Horror:"Horreur",Mystery:"Mystère",Music:"Musique","Sci-Fi":"Science-fiction","Slice of Life":"Tranche de vie",Psychological:"Psychologique",Supernatural:"Surnaturel",Sports:"Sport",MahouShoujo:"Magical girl"};
  const text=(v,n=250)=>typeof v==="string"?v.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,n):"";
  const validId=n=>Number.isSafeInteger(n)&&n>0;
  const links=new Set(["image.tmdb.org","s4.anilist.co","s3.anilist.co","cdn.anilist.co","img.anili.st","s.anilist.co"]);
  function image(value){
    try{
      const u=new URL(value);
      if(u.protocol==="https:"&&links.has(u.hostname)&&!u.username&&!u.password&&!u.search&&!u.hash)return u.href;
    }catch{}
    return "";
  }
  const tmdbArt=(file,size)=>typeof file==="string"&&/^\/[a-zA-Z0-9._-]+$/.test(file)?image("https://image.tmdb.org/t/p/"+size+file):"";
  function parse(raw,kind){
    if(!raw||!validId(raw.id)||raw.adult||raw.isAdult)return null;
    const anime=kind==="anime";
    const title=text(anime?(raw.title?.english||raw.title?.romaji||raw.title?.native):(raw.title||raw.name));
    const poster=anime?image(raw.coverImage?.large||raw.coverImage?.extraLarge):tmdbArt(raw.poster_path,"w500");
    if(!poster||!title)return null;
    const year=String(anime?raw.startDate?.year:raw.release_date||raw.first_air_date).slice(0,4);
    const genreList=anime?raw.genres:raw.genre_ids;
    const labels=Array.isArray(genreList)?genreList.map(g=>anime?(fr[g]||g):genres[g]).filter(g=>typeof g==="string").slice(0,8):[];
    const rating=anime?raw.averageScore/10:raw.vote_average;
    return {
      category:kind,source:anime?"anilist":"tmdb",externalId:raw.id,
      key:"live-"+kind+"-"+raw.id,title,year:/^\d{4}$/.test(year)?year:"",
      genres:labels,overview:text(anime?raw.description:raw.overview,1800),
      poster,banner:anime?image(raw.bannerImage):tmdbArt(raw.backdrop_path,"w1280"),
      runtime:anime&&validId(raw.duration)?raw.duration:null,
      rating:rating>0&&rating<=10?Number(rating):null,
      extra:anime&&validId(raw.episodes)?{totalEpisodes:raw.episodes}:{},
      live:true
    };
  }
  const ttl=6*3600000, memory={},retry={};
  const storage=kind=>"mw27_discovery_fr_"+kind;
  // Les entrées du cache repassent par le même filtre que les réponses réseau.
  function decode(kind,packet){
    if(!Number.isFinite(packet?.time)||packet.time>Date.now()+60000||!Array.isArray(packet.rows))return;
    const results=packet.rows.map(r=>parse(r,kind)).filter(Boolean);
    if(results.length)return {time:packet.time,results};
  }
  for(const kind of categories){
    try{memory[kind]=decode(kind,JSON.parse(localStorage.getItem(storage(kind))));}catch{}
  }
  const query=`query HomeTrends {
    Page(page:1,perPage:20) {
      media(type:ANIME, isAdult:false, sort:[TRENDING_DESC]) {
        id isAdult title { english romaji native } startDate { year }
        coverImage { large } bannerImage description(asHtml:false)
        genres episodes averageScore duration
      }
    }
  }`;
  async function fetchGroup(kind,apiKey,controller){
    const anime=kind==="anime",type=kind==="film"?"movie":"tv";
    const endpoint=anime?"https://graphql.anilist.co":"https://api.themoviedb.org/3/trending/"+type+"/week?language=fr-FR&api_key="+encodeURIComponent(apiKey);
    const options=anime?{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({query})}:{};
    const timer=setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch(endpoint,{...options,signal:controller.signal,credentials:"omit",cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const data=await response.json();
      const raw=anime?data?.data?.Page?.media:data?.results;
      if(!Array.isArray(raw)||data.errors)throw Error("data");
      const rows=raw.filter(r=>parse(r,kind)).slice(0,20).map(r=>{
        const {id,title,name,coverImage,bannerImage,description,genres,episodes,duration,averageScore,startDate,release_date,first_air_date,poster_path,backdrop_path,genre_ids,vote_average,overview}=r;
        return {id,title,name,coverImage,bannerImage,description:text(description,1800),genres,episodes,duration,averageScore,startDate,release_date,first_air_date,poster_path,backdrop_path,genre_ids,vote_average,overview:text(overview,1800)};
      });
      if(!rows.length)throw Error("empty");
      return {time:Date.now(),rows};
    }finally{clearTimeout(timer);}
  }
  function included(kind){
    return navigator.onLine&&mode()!=="local"&&(kind==="anime"||!!readKey());
  }
  function choose(){
    const data=categories.map(kind=>included(kind)&&memory[kind]?.results);
    if(!data.some(Boolean))return {slides:fallback,picks:catalog};
    const saved=new Set(),titles=new Set(),affinity=new Map();
    const genre=g=>fold(fr[g]||g);
    const titleKey=r=>fold(r.title)+"|"+(r.year||"");
    for(const it of items()){
      saved.add(keyOf(it));titles.add(titleKey(it));
      if(mode()!=="taste"||!Array.isArray(it.genres))continue;
      const weight=(it.favorite?5:0)+(it.userRating>=8?3:it.userRating>0&&it.userRating<=4?-3:0)+(it.status==="termine"?1:it.status==="abandonne"?-2:0);
      if(weight)for(const g of it.genres)affinity.set(genre(g),(affinity.get(genre(g))||0)+weight);
    }
    const seen=r=>saved.has(keyOf(r))||titles.has(titleKey(r));
    const score=r=>r.genres.reduce((n,g)=>n+(affinity.get(genre(g))||0),0)/Math.max(1,r.genres.length);
    const unique=new Set();
    function interleave(groups){
      const result=[];
      for(let i=0;i<Math.max(...groups.map(a=>a.length));i++)for(const g of groups)if(g[i])result.push(g[i]);
      return result;
    }
    const pools=categories.map((kind,i)=>{
      const supplied=data[i]||catalog.filter(r=>r.category===kind);
      const cleaned=supplied.filter(r=>{
        const k=titleKey(r);if(unique.has(k))return false;
        unique.add(k);return true;
      });
      const fresh=cleaned.filter(r=>!seen(r));
      const pool=fresh.length?fresh:cleaned;
      return pool.sort((a,b)=>score(b)-score(a));
    });
    const first=interleave(pools.map(p=>{
      const wide=p.filter(r=>r.banner);
      return wide.length?wide:p.filter(r=>r.live);
    }));
    const slides=first.slice(0,5);
    // Garder les visuels larges de la sélection intégrée si un flux n’a pas de bandeau.
    if(!data[0]&&!data[1]&&slides.length>2)slides.length=2;
    const used=new Set(slides.map(titleKey));
    for(const r of [...fallback.filter(r=>!seen(r)),...fallback]){
      if(slides.length>=5)break;
      if(!used.has(titleKey(r))){slides.push(r);used.add(titleKey(r));}
    }
    const groups=pools.map(pool=>{
      const rest=pool.filter(r=>!used.has(titleKey(r)));
      const candidates=rest.length>=3?rest:pool;
      return candidates.slice(0,12);
    });
    const picks=interleave(groups);
    return {slides,picks:picks.length?picks:catalog};
  }
  let generation=0,loading=false,controllers=[],failures=[],lastSignature="",lastMode="",lastKey="";
  function publish(force=false){
    const menu=choose();
    const signature=JSON.stringify([menu.slides.map(r=>r.key),menu.picks.map(r=>r.key),categories.map(k=>included(k)&&memory[k]?.time)]);
    if(force||signature!==lastSignature){lastSignature=signature;onChange(menu);}
    report();
  }
  function report(){
    const available=categories.filter(k=>included(k)&&memory[k]);
    onStatus({loading,available,failures,hasKey:!!readKey(),time:Math.max(0,...available.map(k=>memory[k].time))});
  }
  function configure(){
    if(lastMode===mode()&&lastKey===readKey())return;
    if(lastMode&&lastKey!==readKey()){
      for(const kind of ["film","serie"])if(memory[kind])memory[kind].time=0;
    }
    lastMode=mode();lastKey=readKey();
    generation++;controllers.forEach(c=>c.abort());controllers=[];loading=false;failures=[];
    for(const kind of categories)retry[kind]=0;
    publish();
  }
  async function refresh(force=false){
    configure();
    if(loading||mode()==="local")return;
    if(!navigator.onLine){report();return;}
    const now=Date.now();
    const kinds=categories.filter(k=>included(k)&&(force||
      ((!memory[k]||now-memory[k].time>=ttl)&&now>=(retry[k]||0))));
    if(!kinds.length){report();return;}
    const token=++generation;
    loading=true;failures=[];report();
    controllers=kinds.map(()=>new AbortController());
    await Promise.all(kinds.map(async(kind,i)=>{
      try{
        const packet=await fetchGroup(kind,readKey(),controllers[i]);
        if(token!==generation)return;
        memory[kind]=decode(kind,packet);
        try{localStorage.setItem(storage(kind),JSON.stringify(packet));}catch{}
      }catch(err){
        if(token!==generation)return;
        if(navigator.onLine){failures.push({kind,reason:err.message});retry[kind]=Date.now()+5*60000;}
      }
    }));
    if(token!==generation)return;
    controllers=[];loading=false;
    publish();
  }
  return {configure,refresh,publish,report};
}
