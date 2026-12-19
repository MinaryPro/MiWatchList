/* Pont entre la session REST historique, Google et les services du site. */
"use strict";

function mwSite(session){
  const c=window.MIWATCHLIST_SITE;
  if(!c)return null;
  const previous=(localStorage.getItem("mw22_firebase_url")||"").trim().replace(/\/+$/,"");
  const valid=typeof c.projectId==="string"&&/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(c.projectId)
    &&typeof c.apiKey==="string"&&/^AIza[\w-]{35}$/.test(c.apiKey)
    &&typeof c.databaseURL==="string"&&/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)?\.(?:firebaseio\.com|firebasedatabase\.app)$/.test(c.databaseURL);
  if(!valid || (session?.uid&&previous!==c.databaseURL)){
    document.getElementById("configIssue").hidden=false;
    document.getElementById("configIssue").textContent=valid?
      "Ta session utilise une autre base. Elle reste sur son projet d’origine. Sauvegarde tes titres avant de te déconnecter pour accéder au nouveau projet.":
      "Configuration publique invalide. Les réglages de cet appareil restent en place.";
    return null;
  }
  localStorage.setItem("mw22_firebase_url",c.databaseURL);
  localStorage.setItem("mw22_firebase_apikey",c.apiKey);
  const providers=["tmdb","rawg","youtube"].filter(name=>Array.isArray(c.providers)&&c.providers.includes(name));
  return {apiKey:c.apiKey,projectId:c.projectId,google:c.google===true,solo:c.solo===true,providers,
    endpoint:"https://europe-west1-"+c.projectId+".cloudfunctions.net/mwMedia"};
}

function createMedia(site,session,ensureToken){
  const hosts=new Map([["https://api.themoviedb.org","tmdb"],["https://api.rawg.io","rawg"],["https://www.googleapis.com","youtube"]]);
  const managed=id=>!!site?.providers.includes(id);
  const personal={};
  for(const name of hosts.values())personal[name]=localStorage.getItem("mw22_"+name+"_key")||"";
  function access(name){
    return managed(name)?(session()?.verified?"shared":""):personal[name];
  }
  function save(name,value){
    if(managed(name))return;
    personal[name]=value;
    localStorage.setItem("mw22_"+name+"_key",value);
  }
  function linkText(){
    return !session()?"Se connecter":session().verified?"Mon compte":"Vérifier mon adresse";
  }
  async function request(url,options={}){
    const u=new URL(url,location.href);
    const service=hosts.get(u.origin);
    if(!service||!managed(service)||(service==="youtube"&&!u.pathname.startsWith("/youtube/v3/")))return fetch(url,options);
    if(!session()?.verified)throw Error("Vérifie ton adresse dans Cloud pour activer ce service.");
    const token=await ensureToken();
    u.searchParams.delete("key");
    u.searchParams.delete("api_key");
    const result=await fetch(site.endpoint,{
      method:"POST",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",
      signal:options.signal||AbortSignal.timeout(18000),
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
      body:JSON.stringify({service,path:u.pathname,params:Object.fromEntries(u.searchParams)})
    });
    if(!result.ok){
      if(result.status===401||result.status===403)throw Error("Accès refusé. Vérifie ton compte dans Cloud.");
      if(result.status===429)throw Error("Limite de recherches atteinte. Réessaie plus tard.");
      if(result.status>=500)throw Error("Service temporairement indisponible.");
    }
    return result;
  }
  return {access,save,managed,request:(url,opts)=>mwMeasureService(request,url,opts),linkText};
}

function createAccountPanel({$,site,media,session,save,ensureToken,authCall,authenticate,readFields,
  reload,toast,profiles,hasPending,hasLocal,exportPortable,changeTab,servicesChanged}){
  let pending=false,sdkReady,googleAuth,linkedUser=null,linkTimer;
  const message=(text,problem=false)=>{
    $("accountStatus").textContent=text;
    $("accountStatus").classList.toggle("issue",problem);
  };
  const errorLabels={
    "auth/popup-blocked":"Autorise les fenêtres de connexion pour ce site, puis réessaie.",
    "auth/popup-closed-by-user":"Connexion Google annulée.",
    "auth/cancelled-popup-request":"Connexion Google annulée.",
    "auth/operation-not-allowed":"La connexion Google doit être activée dans Firebase.",
    "auth/unauthorized-domain":"Ce domaine doit être autorisé dans Firebase Authentication.",
    "auth/invalid-credential":"Mot de passe incorrect ou session expirée.",
    "auth/wrong-password":"Mot de passe incorrect.",
    "auth/credential-already-in-use":"Ce compte Google est déjà associé à un autre compte. Tes titres restent séparés.",
    "auth/provider-already-linked":"Google est déjà associé à ce compte.",
    "auth/account-exists-with-different-credential":"Utilise d’abord ton mot de passe, puis choisis « Associer Google ».",
    "auth/network-request-failed":"Connexion impossible. Vérifie ton accès Internet."
  };
  function withBusy(action){
    if(pending)return;
    pending=true;
    message("");
    const buttons=[...$("accountArea").querySelectorAll("button:not(:disabled)")];
    buttons.forEach(b=>b.disabled=true);
    $("accountArea").setAttribute("aria-busy","true");
    return (async()=>{
      try{await action();}
      catch(error){
        const reason=errorLabels[error.code]||(error.code?.startsWith?.("auth/")?"Connexion Google indisponible. Réessaie ou utilise ton e-mail.":error.message);
        message(reason||"Impossible de continuer. Réessaie dans un instant.",true);
      }finally{
        buttons.forEach(b=>b.disabled=false);
        pending=false;
        $("accountArea").removeAttribute("aria-busy");
        paint();
      }
    })();
  }
  function checkFields(){
    const config={firebaseUrl:$("firebaseUrlInput").value.trim(),firebaseApiKey:$("firebaseApiKeyInput").value.trim()};
    if(!config?.firebaseApiKey||!/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)\/*$/i.test(config.firebaseUrl))throw Error("Vérifie l’adresse de la base Firebase et sa clé Web.");
    readFields();
  }
  function email(){
    const input=$("authEmailInput");
    if(!input.value.trim()||!input.checkValidity()){input.focus();throw Error("Saisis ton adresse e-mail.");}
    return input.value.trim();
  }
  const verifyMail=async()=>authCall("sendOobCode",{requestType:"VERIFY_EMAIL",idToken:await ensureToken()});
  async function lookup(force){
    const before=session();
    if(!before||!navigator.onLine)return;
    const token=await ensureToken(force);
    const response=await authCall("lookup",{idToken:token});
    const user=response.users?.[0];
    if(!user||user.localId!==before.uid||session()?.uid!==before.uid)throw Error("Vérification du compte impossible.");
    const verified=user.emailVerified===true;
    const google=!!user.providerUserInfo?.some(p=>p.providerId==="google.com");
    if(verified&&!before.verified&&!force)await ensureToken(true);
    if(session()?.uid!==before.uid)return;
    const passwordLogin=!!user.providerUserInfo?.some(p=>p.providerId==="password");
    save({...session(),verified,google,passwordLogin});
    paint();
    if(before.verified!==verified)servicesChanged();
    return verified;
  }
  function sign(mode){
    if(site?.solo&&mode==="signUp")return;
    withBusy(async()=>{
      checkFields();
      const address=email(),password=$("authPasswordInput").value;
      if(!password || (mode==="signUp"&&password.length<6))throw Error("Saisis un mot de passe d’au moins six caractères.");
      message(mode==="signUp"?"Création du compte…":"Connexion…");
      await authenticate(mode,address,password);
      $("authPasswordInput").value="";
      if(mode==="signUp"){
        try{
          await verifyMail();
          sessionStorage.setItem("mw30_notice","Un lien de vérification vient de t’être envoyé par e-mail.");
        }catch{sessionStorage.setItem("mw30_notice","Compte créé. Dans Cloud, demande le lien de vérification.");}
      }
      reload();
    });
  }
  function paint(){
    const user=session();
    $("authSignUpBtn").hidden=!!site?.solo;
    $("authLoggedIn").hidden=!user;
    $("session35").hidden=!user;
    $("deviceExpiry35").textContent=user?.expiresAt?"Renouvellement de la session vers "+new Date(user.expiresAt).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})+".":"";
    $("reset35").hidden=!user?.email||!user?.passwordLogin;
    $("authSignOutBtn").hidden=!user;
    $("authLoggedOut").hidden=!!user;
    $("syncNowBtn").hidden=!user;
    $("authUserText").textContent=user?.email||"";
    $("authBadge").textContent=user?.email?.[0]?.toUpperCase()||"";
    $("authSummary").textContent=user?.verified?"Adresse vérifiée"+(user.google?" · Google associé":""):"Compte par e-mail";
    $("verifyBlock").hidden=!user||user.verified===true;
    $("sessionHint").hidden=!!user||!hasLocal();
    $("googleLogin").hidden=!site?.google||!!user;
    $("googleLinkArea").hidden=!site?.google||!user||user.google===true;
    $("googleLogin").disabled=$("googleLinkStart").disabled=!googleAuth;
    $("googleLinkStart").textContent=googleAuth?"Associer Google":"Préparation de Google…";
    $("googleLoginText").textContent=googleAuth?"Continuer avec Google":"Préparation de Google…";
    $("profileControls").hidden=!user;
    $("cloudIntro").hidden=!!user;
    $("apiAccount").textContent=media.linkText();
    $("sharedServices").hidden=!site?.providers.length;
    $("sharedList").replaceChildren();
    for(const [name,label] of [["tmdb","Films et séries"],["rawg","Jeux vidéo"],["youtube","Musique"]]){
      const input=$(name+"KeyInput");
      input.closest(".field").hidden=media.managed(name);
      if(!media.managed(name))continue;
      const row=document.createElement("li"),status=document.createElement("strong");
      status.textContent=user?.verified?"Activé":user?"E-mail à vérifier":"Connexion requise";
      row.append(label,status);
      $("sharedList").append(row);
    }
    $("personalHelp").hidden=site?.providers.length===3;
    $("prefs").children[1].textContent=site?.providers.length?"Services":"Clés API";
    $("firebaseSetup").hidden=!!site;
    $("firebaseSetup").open=!site&&!user;
    $("accountAccess").textContent=user?"Gérer mon compte":"Se connecter ou créer un compte";
    $("accountAccess").hidden=!site&&!user;
    $("profileAccount").hidden=!site&&!user;
    $("profileAccount").textContent=user?"Gérer mon compte":"Se connecter ou créer un compte";
    $("saveFirebase").hidden=!!site||!!user;
    if(site?.providers.includes("tmdb"))$("nightKeys").textContent=media.linkText();
  }
  // Firebase Auth ne persiste pas de deuxième session. Le SDK ne sert qu’à la fenêtre Google.
  async function loadGoogle(){
    if(!site?.google||sdkReady)return;
    if(!navigator.onLine){message("La connexion Google nécessite Internet.");return;}
    try{
      const base="https://www.gstatic.com/firebasejs/13.5.1/";
      sdkReady=Promise.all([import(base+"firebase-app.js"),import(base+"firebase-auth.js")]);
      const [app,sdk]=await sdkReady;
      const instance=app.initializeApp({apiKey:site.apiKey,projectId:site.projectId,authDomain:site.projectId+".firebaseapp.com"},"mw-google");
      const auth=sdk.initializeAuth(instance,{persistence:sdk.inMemoryPersistence,popupRedirectResolver:sdk.browserPopupRedirectResolver});
      auth.languageCode="fr";
      googleAuth={auth,sdk};
      paint();
    }catch{
      sdkReady=null;
      message("Google n’a pas pu être chargé. Utilise ton e-mail ou rouvre l’onglet Cloud.",true);
      $("googleLoginText").textContent="Google indisponible";
      $("googleLinkStart").textContent="Google indisponible";
    }
  }
  async function resetLink(){
    clearTimeout(linkTimer);
    $("linkPassword").value="";
    $("linkChallenge").hidden=true;
    $("googleLinkStart").hidden=false;
    $("linkConfirm").hidden=true;
    $("linkAuth").hidden=false;
    linkedUser=null;
    if(googleAuth)await googleAuth.sdk.signOut(googleAuth.auth).catch(()=>{});
  }
  function useGoogle(link){
    if(!googleAuth)return;
    withBusy(async()=>{
      const {auth,sdk}=googleAuth;
      const provider=new sdk.GoogleAuthProvider();
      provider.setCustomParameters({prompt:"select_account"});
      const original=link?session()?.uid:null;
      if(link&&(!linkedUser||linkedUser.uid!==original))throw Error("Confirme de nouveau ton mot de passe.");
      clearTimeout(linkTimer);
      try{
        const result=await (link?sdk.linkWithPopup(linkedUser,provider):sdk.signInWithPopup(auth,provider));
        const u=result.user;
        if(!u?.uid||!u.refreshToken||!u.email||(link&&u.uid!==original))throw Error("Compte différent. La session initiale est conservée.");
        const idToken=await u.getIdToken(true);
        save({uid:u.uid,email:u.email,idToken,refreshToken:u.refreshToken,expiresAt:Date.now()+3500000,verified:u.emailVerified===true,google:true});
        if(link)sessionStorage.setItem("mw30_notice","Google associé. Ta bibliothèque reste dans le même compte.");
        reload();
      }finally{await resetLink();}
    });
  }
  $("saveFirebase").onclick=()=>withBusy(async()=>{
    checkFields();
    toast("Projet Firebase enregistré sur cet appareil.");
  });
  $("authSignUpBtn").onclick=()=>sign("signUp");
  $("authForm").onsubmit=e=>{e.preventDefault();sign("signIn");};
  $("passwordReset").onclick=()=>withBusy(async()=>{
    checkFields();
    try{await authCall("sendOobCode",{requestType:"PASSWORD_RESET",email:email()});}
    catch(e){if(e.reason!=="EMAIL_NOT_FOUND")throw e;}
    message("Si un compte existe, tu recevras un lien pour choisir un nouveau mot de passe.");
  });
  $("verifySend").onclick=()=>withBusy(async()=>{
    await verifyMail();
    message("Lien envoyé. Ouvre-le, puis clique sur « J’ai vérifié mon adresse ».");
  });
  $("verifyCheck").onclick=()=>withBusy(async()=>{
    if(!navigator.onLine)throw Error("Reconnecte-toi à Internet pour vérifier ton adresse.");
    const ok=await lookup(true);
    message(ok?"Adresse vérifiée.":"Vérification en attente. Ouvre le lien reçu par e-mail.",!ok);
  });
  $("googleLogin").onclick=()=>useGoogle(false);
  $("googleLinkStart").onclick=()=>{
    $("googleLinkStart").hidden=true;
    $("linkChallenge").hidden=false;
    $("linkPassword").focus();
  };
  $("linkCancel").onclick=()=>resetLink();
  $("linkAuthBtn").onclick=()=>withBusy(async()=>{
    const {auth,sdk}=googleAuth,pwd=$("linkPassword").value;
    $("linkPassword").value="";
    if(!pwd)throw Error("Saisis le mot de passe de ton compte MiWatchList.");
    const {user}=await sdk.signInWithEmailAndPassword(auth,session().email,pwd);
    if(user.uid!==session()?.uid){await resetLink();throw Error("Le compte est différent.");}
    linkedUser=user;
    $("linkAuth").hidden=true;
    $("linkConfirm").hidden=false;
    linkTimer=setTimeout(()=>resetLink(),120000);
  });
  $("linkGoogle").onclick=()=>useGoogle(true);
  $("reset35").onclick=()=>withBusy(async()=>{
    const address=session()?.email;
    if(!address||!session()?.passwordLogin||!confirm("Envoyer un lien de réinitialisation à "+address+" ?"))return;
    await authCall("sendOobCode",{requestType:"PASSWORD_RESET",email:address});
    message("Consulte ta messagerie pour choisir un nouveau mot de passe.");
  });
  $("authSignOutBtn").onclick=()=>{
    if(pending)return;
    if(hasPending()&&!confirm("Des changements restent à synchroniser sur cet appareil. Ils seront disponibles en te reconnectant au même compte. Continuer ?"))return;
    save(null);reload();
  };
  $("accountAccess").onclick=()=>changeTab(2);
  $("apiAccount").onclick=()=>changeTab(2);
  $("copyLocal").onclick=exportPortable;
  function open(){
    paint();
    profiles.refresh();
    if(site?.google&&!session()?.google)loadGoogle();
    if(session()&&!pending&&navigator.onLine)lookup(false).catch(()=>{});
  }
  function clear(){
    $("authPasswordInput").value="";
    $("linkPassword").value="";
    message("");
    if(!pending)resetLink();
  }
  function start(){
    paint();
    const notice=sessionStorage.getItem("mw30_notice");
    if(notice){sessionStorage.removeItem("mw30_notice");toast(notice,{duration:8000});}
    if(site&&session()&&!session().verified)lookup(false).catch(()=>{});
    addEventListener("online",()=>{
      if(site&&session()&&!session().verified)lookup(false).catch(()=>{});
      if(site?.google&&!$("cloudPane").hidden&&$("settingsOverlay").classList.contains("open"))loadGoogle();
    });
  }
  return {start,open,paint,clear,busy:()=>pending};
}
