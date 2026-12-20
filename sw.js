// Pour une nouvelle livraison, augmenter VERSION ici et dans index.html.
const VERSION = '4.0.3';
const root = self.registration.scope;
const prefix = 'miwatchlist:' + root + ':';
const shell = prefix + 'app:' + VERSION;
const covers = prefix + 'public-posters';
const url = path => new URL(path, root).href;
const files = ['index.html','app.js','follow.js','catalog.js','reconciliation.js','tracking.js','experience.js','diagnostic.js','calendar.js','cinema.js','universal.js','taste.js','library-tools.js','site-config.js','accounts.js','preferences.js','tonight.js','recommendations.js','discovery.js','style.css','storage.js','pwa.js','manifest.webmanifest',
  // Les visuels encodés en double servent uniquement à l’export depuis le disque.
  'assets/aot.webp',
  'assets/arcane2.webp',
  'assets/bad.webp',
  'assets/bat.webp',
  'assets/blade.webp',
  'assets/dark.webp',
  'assets/death.webp',
  'assets/demon.webp',
  'assets/dune.webp',
  'assets/frieren.webp',
  'assets/h10.webp',
  'assets/h12.webp',
  'assets/h15.webp',
  'assets/h17.webp',
  'assets/h3.webp',
  'assets/icon-180.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/incep.webp',
  'assets/inter.webp',
  'assets/last.webp',
  'assets/opp.webp',
  'assets/queens.webp',
  'assets/sever.webp',
  'assets/spider.webp',
  'assets/spirited.webp',
  'assets/yourname.webp'
].map(url);
const home = url('index.html');
const directory = new Set(files);

// addAll est atomique. Une livraison incomplète ne remplace pas le cache actif.
async function installShell(){
  const cache=await caches.open(shell);
  const config=url('site-config.js');
  const previous=await caches.match(config);
  await cache.addAll(files.filter(path=>path!==config).map(path=>new Request(path,{cache:'reload',credentials:'omit'})));
  try{
    const r=await fetch(config,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(6000)});
    if(!r.ok||!/javascript/i.test(r.headers.get("Content-Type")||""))throw Error();
    await cache.put(config,r);
  }catch{if(previous)await cache.put(config,previous);}
}
self.addEventListener('install', event=>event.waitUntil(installShell()));
self.addEventListener('activate', event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if(name.startsWith(prefix+'app:')&&name!==shell)await caches.delete(name);
  }
  await self.clients.claim();
})()));

self.addEventListener('message', event=>{
  const reply=message=>event.ports[0]?.postMessage(message);
  if(event.data==='ACTIVATE')event.waitUntil(self.skipWaiting());
  if(event.data==='INFO')reply({version:VERSION});
  if(event.data==='RESET')event.waitUntil((async()=>{
    try{
      const latest=await fetch(url('sw.js'),{cache:'no-store'});
      if(!latest.ok || !(await latest.text()).includes("const VERSION = '"+VERSION+"';")){
        reply({update:true});return;
      }
      await installShell();
      await caches.delete(covers);
      reply({ok:true});
    }catch{reply({ok:false});}
  })());
});

// Seules des images publiques sans paramètres ni authentification sont admissibles.
const imageHosts=new Set(['image.tmdb.org','s4.anilist.co','s3.anilist.co','cdn.anilist.co','s.anilist.co','covers.openlibrary.org','media.rawg.io','cdn.myanimelist.net']);
let queue=Promise.resolve();
async function publicImage(request){
  const cache=await caches.open(covers);
  const known=await cache.match(request.url);
  if(known)return known;
  let response;
  try{
    response=await fetch(request.url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'});
  }catch{return fetch(request);}
  if(!response.ok || !response.headers.get('Content-Type')?.startsWith('image/'))return fetch(request);
  if(/no-store|private/i.test(response.headers.get('Cache-Control')||''))return response;
  const copy=response.clone();
  queue=queue.then(async()=>{
    const blob=await copy.blob();
    if(blob.size>1024*1024)return;
    const keys=await cache.keys();
    for(const entry of keys.slice(0,Math.max(0,keys.length-349)))await cache.delete(entry);
    await cache.put(request.url,new Response(blob,{headers:{'Content-Type':blob.type}}));
  }).catch(()=>{});
  return response;
}
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET'||r.headers.has('Authorization')||r.headers.has('Range'))return;
  const u=new URL(r.url);
  if(r.destination==='image'&&u.protocol==='https:'&&imageHosts.has(u.hostname)&&!u.search){
    const response=publicImage(r).catch(()=>fetch(r));
    event.respondWith(response);
    event.waitUntil(response.then(()=>queue,()=>{}));
    return;
  }
  if(!u.href.startsWith(root))return;
  u.search='';u.hash='';
  const key=r.mode==='navigate'&&u.href===root?home:u.href;
  if(!directory.has(key))return;
  // La configuration publique peut changer sans nouvelle version du site.
  if(key===url("site-config.js")){
    event.respondWith((async()=>{
      const cache=await caches.open(shell);
      const old=await cache.match(key);
      try{
        const response=await fetch(key,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(2200)});
        if(response.ok&&/javascript/i.test(response.headers.get("Content-Type")||"")){
          await cache.put(key,response.clone()).catch(()=>{});
          return response;
        }
        if(!old)return response;
      }catch(error){if(!old)throw error;}
      return old;
    })());
    return;
  }
  event.respondWith(caches.open(shell).then(cache=>cache.match(key)).then(hit=>hit||fetch(r)));
});

self.addEventListener('notificationclick',event=>{
  if(event.notification.data?.type!=='mi-release')return;
  event.notification.close();
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window'});
    const tab=tabs.find(t=>t.url.startsWith(root));
    if(tab){await tab.focus();tab.postMessage('OPEN_RELEASES');}
    else await self.clients.openWindow(root+'#calendar');
  })());
});
