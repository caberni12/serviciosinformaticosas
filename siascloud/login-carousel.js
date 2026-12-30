(() => {
  "use strict";
  const root=document.getElementById("loginCarousel");
  if(!root)return;
  const frame=root.querySelector(".auth-carousel-frame");
  let image=root.querySelector("#loginCarouselImage");
  const caption=root.querySelector("#loginCarouselCaption");
  const controls=root.querySelector(".auth-carousel-controls");
  const play=root.querySelector("[data-carousel-play]");
  const dots=root.querySelector(".auth-carousel-dots");
  const status=root.querySelector("[data-carousel-status]");
  const boot=document.getElementById("boot");
  // Static captures of the fictitious demo company, never of signed-in customer data.
  const slides=[
    ["login-workspace.webp","Inicio","Accesos por perfil"],
    ["login-pos.webp","Punto de venta","Catálogo, ticket y cobro"],
    ["login-products.webp","Productos","Catálogo y listas de precios"],
    ["login-inventory.webp","Inventario","Existencias y bodegas"],
    ["login-reports.webp","Reportes","Indicadores comerciales"]
  ];
  const version=new URL(image.src,document.baseURI).search;
  const desktop=window.matchMedia("(min-width:761px)");
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const delay=6500;
  let current=0,requested=0,loading=false,serial=0,timer=null;
  let paused=reduced.matches,hover=false;
  const canShow=()=>desktop.matches&&!document.hidden&&!boot.classList.contains("hidden");
  const stopTimer=()=>{if(timer!==null)clearTimeout(timer);timer=null;};
  const rotationIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';
  const startIcon='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m8 4 13 8-13 8z"/></svg>';
  function updatePlay(){
    const label=paused?"Reproducir carrusel":"Pausar carrusel";
    play.setAttribute("aria-label",label);play.title=label;
    play.innerHTML=paused?startIcon:rotationIcon;
  }
  function schedule(){
    stopTimer();
    if(!paused&&!hover&&canShow()&&!loading)timer=setTimeout(()=>show(current+1,false),delay);
  }
  function announce(){
    const [,name,description]=slides[current];
    status.textContent=`Diapositiva ${current+1} de ${slides.length}: ${name}. ${description}.`;
  }
  function markCurrent(){
    [...dots.children].forEach((dot,index)=>{
      if(index===current)dot.setAttribute("aria-current","true");
      else dot.removeAttribute("aria-current");
    });
  }
  async function show(index,manual){
    stopTimer();
    const target=(index+slides.length)%slides.length;
    requested=target;
    const sequence=++serial;
    if(target===current){
      loading=false;
      if(manual)announce();schedule();return;
    }
    loading=true;
    const [file,name,description]=slides[target];
    // Load just the selected slide; no alternative image downloads on mobile
    // and no blank image or change in figure dimensions while loading.
    const next=new Image(1150,457);
    next.id="loginCarouselImage";next.alt=`Vista de demostración: ${name} de SiasCloud ERP`;next.decoding="async";
    next.src=file+version;
    try{
      if(next.decode)await next.decode();
      else if(!next.complete)await new Promise((resolve,reject)=>{next.onload=resolve;next.onerror=reject;});
      if(sequence!==serial)return;
      if(!next.naturalWidth)throw new Error("Imagen no disponible");
      frame.replaceChildren(next);image=next;current=target;
      caption.textContent=`${name} · ${description}`;
      markCurrent();
      if(manual)announce();
      if(!reduced.matches&&typeof image.animate==="function")image.animate([{opacity:.45},{opacity:1}],{duration:260,easing:"ease-out"});
    }catch(error){
      if(sequence!==serial)return;
      // If an optional capture fails, keep the last working slide and pause.
      requested=current;paused=true;updatePlay();
      if(manual)status.textContent="No fue posible cargar la vista. Puedes seleccionar otra diapositiva.";
    }finally{
      if(sequence===serial){loading=false;schedule();}
    }
  }
  function pause(){paused=true;updatePlay();stopTimer();}
  function manual(index){pause();show(index,true);}
  slides.forEach(([,name],index)=>{
    const dot=document.createElement("button");
    dot.type="button";dot.className="auth-carousel-dot";
    dot.setAttribute("aria-label",`Mostrar ${name} (${index+1} de ${slides.length})`);
    dot.title=name;
    dot.addEventListener("click",()=>manual(index));
    dots.append(dot);
  });
  root.querySelector("[data-carousel-prev]").addEventListener("click",()=>manual(requested-1));
  root.querySelector("[data-carousel-next]").addEventListener("click",()=>manual(requested+1));
  play.addEventListener("click",()=>{paused=!paused;updatePlay();schedule();});
  root.addEventListener("mouseenter",()=>{hover=true;stopTimer();});
  root.addEventListener("mouseleave",()=>{hover=false;schedule();});
  root.addEventListener("focusin",event=>{
    // Keyboard navigation stops automatic motion; explicit Reproducir resumes.
    if(!root.contains(event.relatedTarget)&&event.target.matches(":focus-visible"))pause();
  });
  root.addEventListener("keydown",event=>{
    if(event.key==="ArrowLeft"||event.key==="ArrowRight"){
      event.preventDefault();manual(requested+(event.key==="ArrowLeft"?-1:1));
    }
  });
  function visibility(){if(canShow())schedule();else stopTimer();}
  desktop.addEventListener("change",visibility);
  reduced.addEventListener("change",()=>{if(reduced.matches)pause();else schedule();});
  document.addEventListener("visibilitychange",visibility);
  new MutationObserver(visibility).observe(boot,{attributes:true,attributeFilter:["class"]});
  controls.hidden=false;markCurrent();updatePlay();schedule();
})();
