"use strict";
function mwExperience({$,render,open,close,selecting,remove,plan}){
  const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scrolls=new Map(),grid=$("grid"),nav=$("pages35"),pager=$("page35");
  let page=0,signature="";
  function limit(rows,selection){
    const size=320,count=Math.ceil(rows.length/size);
    if(signature!==selection){signature=selection;page=0;}
    nav.hidden=count<=1;
    if(nav.hidden){page=0;return rows;}
    page=Math.min(page,count-1);
    if(pager.options.length!==count){
      pager.replaceChildren();
      for(let i=0;i<count;i++)pager.add(new Option((i+1)+" / "+count,String(i)));
    }
    pager.value=String(page);
    $("prev35").disabled=!page;$("next35").disabled=page===count-1;
    return rows.slice(page*size,(page+1)*size);
  }
  function change(n){
    page=n;render();
    grid.scrollIntoView({block:"start"});grid.firstElementChild?.focus({preventScroll:true});
  }
  $("prev35").onclick=()=>change(page-1);$("next35").onclick=()=>change(page+1);
  pager.onchange=()=>change(Number(pager.value));
  function position(from,to){
    scrolls.set(from,window.scrollY);
    return from===to?0:scrolls.get(to)||0;
  }
  function menu(card){
    if(selecting()||!card.isConnected||document.querySelector("dialog[open]"))return;
    const it=card._row;
    const box=document.createElement("dialog");box.className="sheet35 menu35";box.id="shortcuts35";
    const title=document.createElement("h2");title.textContent=it.title;
    box.setAttribute("aria-label",it.title);box.append(title);
    function choice(label,fn,cls=""){
      const b=document.createElement("button");b.className=cls;b.textContent=label;b.type="button";
      b.onclick=()=>{box.close();if(card.isConnected)fn();};box.append(b);
    }
    choice("Ouvrir la fiche",()=>open(it.id));
    const add=card.querySelector(".advance");
    if(add)choice(add.title,()=>add.click());
    choice(it.favorite?"Retirer des favoris":"Ajouter aux favoris",()=>card.querySelector(".fav-btn").click());
    choice("Ajouter une date",()=>plan(it.id));
    choice("Déplacer dans la corbeille",()=>remove([it.id]),"danger35");
    choice("Fermer",()=>{},"quiet35");
    // Un clic synthétique peut être envoyé à la feuille au relâchement du doigt.
    let pressed=false;
    box.addEventListener("pointerdown",()=>{pressed=true;});
    box.addEventListener("click",e=>{
      if(!pressed&&e.detail>0&&performance.now()<suppress){
        e.stopImmediatePropagation();e.preventDefault();
      }
    },true);
    box.onclose=()=>box.remove();
    box.onclick=e=>{if(e.target===box)box.close();};
    document.body.append(box);box.showModal();
  }
  const target=e=>e.target.closest(".card");
  grid.addEventListener("contextmenu",e=>{
    const c=target(e);if(!c||selecting())return;
    e.preventDefault();if(hold)suppress=performance.now()+800;cancel();menu(c);
  });
  let timer=0,hold=null,suppress=0;
  function cancel(){clearTimeout(timer);hold=null;}
  grid.addEventListener("pointerdown",e=>{
    cancel();const c=target(e);
    if(e.pointerType!=="touch"||!e.isPrimary||!c||selecting()||e.target.closest("button"))return;
    hold=e;timer=setTimeout(()=>{suppress=performance.now()+800;menu(c);cancel();},520);
  });
  grid.addEventListener("pointermove",e=>{if(hold&&Math.hypot(e.clientX-hold.clientX,e.clientY-hold.clientY)>9)cancel();});
  for(const name of ["pointercancel","pointerup","pointerleave"])grid.addEventListener(name,cancel);
  grid.addEventListener("click",e=>{if(performance.now()<suppress){e.preventDefault();e.stopImmediatePropagation();}},true);
  grid.addEventListener("keydown",e=>{
    if((e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")&&target(e)){e.preventDefault();menu(target(e));}
  });
  const panel=$("detailModal"),overlay=$("detailOverlay");
  let start=null;
  panel.addEventListener("touchstart",e=>{
    start=e.touches.length===1&&overlay.scrollTop<=0&&panel.scrollTop<=0&&e.target.closest("#grab40")?e.touches[0]:null;
  },{passive:true});
  panel.addEventListener("touchcancel",()=>start=null);
  panel.addEventListener("touchend",e=>{
    if(!start)return;
    const t=e.changedTouches[0],dy=t.clientY-start.clientY,dx=t.clientX-start.clientX;
    start=null;if(dy>85&&dy>Math.abs(dx)*1.6)close();
  },{passive:true});
  function origin(row){
    if(reduced()||!grid.getClientRects().length)return null;
    const card=[...grid.children].find(c=>c._row.id===row.id);
    const rect=card?.querySelector(".poster-wrap img")?.getBoundingClientRect();
    return rect?.height&&rect.bottom>0&&rect.top<innerHeight?rect:null;
  }
  function enter(rect){
    const poster=panel.querySelector(".modal-poster");
    if(!rect||!poster||!poster.animate)return;
    const dest=poster.getBoundingClientRect();
    if(!dest.width||!dest.height)return;
    const scale=Math.min(1.35,Math.max(.7,rect.width/dest.width));
    const x=(rect.left+rect.width/2-dest.left-dest.width/2)*.24;
    const y=(rect.top+rect.height/2-dest.top-dest.height/2)*.24;
    poster.animate([{transform:"translate("+x+"px,"+y+"px) scale("+scale+")",opacity:.2},{transform:"none",opacity:1}],{duration:225,easing:"cubic-bezier(.18,.8,.2,1)"});
  }
  grid.addEventListener("load",e=>{
    if(!reduced()&&e.target.matches(".poster-wrap img")&&e.target.animate)e.target.animate([{opacity:.18},{opacity:1}],{duration:165});
  },true);
  return {limit,position,origin,enter,first:()=>{page=0;}};
}
