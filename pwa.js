(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const localVersion=$('appVersion').textContent;
  const sw=navigator.serviceWorker;
  const standalone=matchMedia('(display-mode: standalone)');
  const status=text=>{$('appUpdateStatus').textContent=text;};
  let promptInstall,reg,checking=false,updating=false,ready=false,resetting=false;
  let waiting=null,refresh=false,later=false,lastCheck=0;
  let previous=sw?.controller;
  function showMode(){
    const installed=standalone.matches||navigator.standalone===true;
    $('appMode').textContent=installed?'Application':'Navigateur';
    $('installApp').hidden=installed;
    if(installed||promptInstall)$('installHelp').hidden=true;
    $('installApp').textContent=promptInstall?'Installer MiWatchList':'Comment installer MiWatchList ?';
    $('installApp').setAttribute('aria-expanded',!$('installHelp').hidden);
  }
  showMode();
  standalone.addEventListener?.('change',showMode);
  addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();promptInstall=event;showMode();
  });
  addEventListener('appinstalled',()=>{promptInstall=null;showMode();$('installApp').hidden=true;$('appMode').textContent='Installée';});
  $('installApp').onclick=async()=>{
    if(!promptInstall){$('installHelp').hidden=!$('installHelp').hidden;showMode();return;}
    const offer=promptInstall;
    promptInstall=null;showMode();
    try{await offer.prompt();await offer.userChoice;}catch{$('installHelp').hidden=false;showMode();}
  };
  function render(){
    $('appNetwork').textContent=navigator.onLine?'En ligne':'Hors connexion';
    $('appNetwork').toggleAttribute('data-offline',!navigator.onLine);
    $('appReady').textContent=ready?'Disponible':reg?.installing?'Téléchargement…':reg?.active?'Préparation…':'Indisponible';
    const available=!!waiting||refresh;
    $('checkApp').hidden=available;
    $('checkApp').disabled=!reg||checking||resetting||!navigator.onLine;
    $('applyApp').hidden=!available;
    $('applyApp').disabled=$('updateNow').disabled=updating||resetting;
    $('resetApp').disabled=!ready||available||checking||resetting||!navigator.onLine;
    $('updateNotice').hidden=!available||later||updating;
  }
  function message(worker,type,limit=4000){
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();reject(Error('timeout'));},limit);
      channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
      worker.postMessage(type,[channel.port2]);
    });
  }
  async function offer(worker){
    if(waiting!==worker)later=false;
    waiting=worker;
    let version='';
    try{version=(await message(worker,'INFO')).version;}catch{}
    if(waiting!==worker)return;
    const caption='MiWatchList'+(version?' '+version:'')+' est prête. L’application va se recharger lors de la mise à jour.';
    $('updateCaption').textContent=caption;
    status(caption);
    render();
  }
  function reloadOffer(){
    refresh=true;waiting=null;
    const caption='La mise à jour est installée. Recharge MiWatchList pour en profiter.';
    status(caption);$('updateCaption').textContent=caption;
    $('applyApp').textContent=$('updateNow').textContent='Recharger';
    render();
  }
  function watch(worker){
    if(!worker)return;
    const update=()=>{
      if(worker.state==='installed'&&reg.active)offer(worker);
      else if(worker.state==='activated'){ready=true;if(!refresh&&!waiting)status('MiWatchList est à jour.');}
      else if(worker.state==='redundant'&&!updating){
        if(waiting===worker)waiting=null;
        if(!refresh&&!waiting)status('Téléchargement interrompu. Réessaie dans quelques instants.');
      }
      else if(worker.state==='installing')status('Téléchargement de l’application…');
      render();
    };
    worker.addEventListener('statechange',update);
    update();
  }
  async function check(manual=false){
    if(!reg||checking||resetting||updating||!navigator.onLine||refresh)return;
    if(reg.waiting){await offer(reg.waiting);return;}
    if(reg.installing)return;
    if(!manual&&Date.now()-lastCheck<60000)return;
    lastCheck=Date.now();checking=true;render();
    if(manual)status('Recherche en cours…');
    try{
      await reg.update();
      if(reg.waiting)await offer(reg.waiting);
      else if(!reg.installing&&!waiting&&!refresh)status('MiWatchList est à jour.');
    }catch{status('Vérification impossible. Réessaie avec une connexion stable.');}
    finally{checking=false;render();}
  }
  $('checkApp').onclick=()=>check(true);
  $('updateLater').onclick=()=>{later=true;render();};
  $('updateNow').onclick=$('applyApp').onclick=()=>{
    if(!window.miCanReload?.()||updating)return;
    if(refresh){location.reload();return;}
    if(!waiting)return;
    updating=true;render();
    status('Activation en cours…');
    waiting.postMessage('ACTIVATE');
    setTimeout(()=>{
      if(updating){updating=false;later=false;render();status('Ferme toutes les fenêtres de MiWatchList et rouvre l’application.');}
    },9000);
  };
  $('resetApp').onclick=async()=>{
    if(!reg?.active||resetting||!navigator.onLine||!confirm('Renouveler les fichiers et vider les affiches en cache ? Tes titres et ta progression seront conservés.'))return;
    resetting=true;render();
    const label=$('cacheStatus');
    label.textContent='Téléchargement des fichiers…';
    try{
      const answer=await message(reg.active,'RESET',60000);
      if(answer.update){label.textContent='Effectue la mise à jour avant de vider le cache.';return;}
      if(!answer.ok)throw Error();
      label.textContent='Cache renouvelé. Ta bibliothèque est conservée.';
    }catch{label.textContent='Renouvellement impossible. Vérifie ta connexion puis réessaie.';}
    finally{resetting=false;render();check();}
  };
  addEventListener('online',()=>{render();check(true);});
  addEventListener('offline',()=>{render();if(!waiting&&!refresh)status('La vérification reprendra au retour de la connexion.');});
  render();
  if(!sw||!isSecureContext||location.protocol==='file:'){
    $('installApp').hidden=true;
    status('Ouvre le site en HTTPS pour activer l’installation et les mises à jour.');
    return;
  }
  sw.addEventListener('controllerchange',()=>{
    const old=previous; previous=sw.controller;
    if(!previous)return;
    ready=true;
    if(updating){location.reload();return;}
    // Une mise à jour lancée ailleurs ne doit jamais interrompre une saisie ici.
    if(old&&old.scriptURL===previous.scriptURL)reloadOffer();
    else render();
  });
  async function connect(){
    try{
      reg=await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
      reg.addEventListener('updatefound',()=>watch(reg.installing));
      ready=reg.active?.state==='activated';
      if(reg.waiting)offer(reg.waiting);
      else if(reg.installing)watch(reg.installing);
      else if(!navigator.onLine)status('La vérification reprendra au retour de la connexion.');
      else check();
      if(reg.active){
        const info=await message(reg.active,'INFO').catch(()=>null);
        if(info&&info.version!==localVersion&&!reg.waiting&&!reg.installing)reloadOffer();
      }
      sw.ready.then(()=>{ready=true;render();});
      render();
    }catch{status('Installation impossible. Vérifie la connexion et les fichiers publiés.');render();}
  }
  connect();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  setInterval(()=>{if(!document.hidden)check();},3600000);
})();
