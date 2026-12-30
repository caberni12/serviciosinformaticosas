(() => {
  'use strict';
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stages=['RECEIVED','PREPARING','READY','DELIVERED'];
  const titles={RECEIVED:'Recibido',PREPARING:'En preparación',READY:'Listo para retirar',DELIVERED:'Entregado'};
  const buttons={RECEIVED:'Activar seguimiento',PREPARING:'Preparar pedido',READY:'Marcar listo',DELIVERED:'Marcar entregado'};
  const allowedFields=['id','number','state','received_at','started_at','ready_at','delivered_at'];
  const validDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
  const validRows=rows=>Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==='string'&&typeof r.number==='string'&&(r.state===null||stages.includes(r.state))).map(r=>Object.fromEntries(allowedFields.map(k=>[k,r[k]??null]))):[];
  const safeSnapshot=r=>{
    if(!r||!Array.isArray(r.rows)||!validDate(r.verified_at))throw new Error('No se confirmó una actualización de los pedidos.');
    return {rows:validRows(r.rows),verified_at:r.verified_at,has_more:Boolean(r.has_more),screen_count:Number(r.screen_count||0)};
  };
  const friendly=e=>e?.code==='ACCION_NO_EXISTE'||e?.code==='PREPARACION_PEDIDOS_ACTUALIZACION_REQUERIDA'||e?.code==='ACTUALIZACION_BASE_REQUERIDA'||/ACCION_NO_EXISTE|no reconocida|acción no|order_preparation/i.test(String(e?.message||''))?
    'Para habilitar la preparación, actualiza la base SQL y la función ERP a B28.25. Los pedidos comerciales siguen disponibles.':
    e?.code==='PEDIDO_PREPARACION_CONTEXTO_CAMBIO'?'Cambió la empresa o sucursal. Abre Pedidos nuevamente.':
    e?.code==='OBSOLETE_VIEW'?'Cambió la vista. Abre Pedidos nuevamente.':'No se pudo verificar la preparación de pedidos. Reintenta cuando se restablezca la conexión.';
  const scopeFor=A=>({
    company_id:A.state.me?.companyId,
    branch_id:A.state.me?.branchesEnabled?A.state.me.branchId:null
  });
  const scopeGuard=A=>{
    const scope=scopeFor(A),token=A.state.token;
    const matches=()=>!!token&&A.state.token===token&&A.state.me?.companyId===scope.company_id&&(A.state.me?.branchesEnabled?A.state.me.branchId:null)===scope.branch_id&&A.state.branchScope!=='ALL'&&A.can('SALES_VIEW')&&!A.state.me?.user?.must_change_password;
    const read=async()=>{
      if(!matches())throw new Error('La sesión, empresa o sucursal cambió. Cierra esta pantalla y vuelve a abrirla en Pedidos.');
      const r=await A.erpCall('orders.preparation.screen',scope);
      if(!matches())throw new Error('La sesión, empresa o sucursal cambió. Cierra esta pantalla y vuelve a abrirla en Pedidos.');
      return safeSnapshot(r);
    };
    return {scope,matches,read};
  };
  function staff(A){
    const guard=scopeGuard(A),allBranches=A.state.branchScope==='ALL';
    const canAdvance=()=>A.can('SALES_MANAGE')||A.can('ORDER_PREPARATION_MANAGE');
    let rows=new Map(),available=false,pending=false,timer=null,panel=null,drawFn=null,message=allBranches?'Selecciona una sucursal concreta para ver y gestionar su pantalla de preparación.':'Comprobando conexión de preparación…';
    const isCurrent=()=>panel?.isConnected&&A.state.route==='orders'&&guard.matches();
    function markup(){return `<section class="card order-preparation-panel" id="orderPreparationPanel"><div class="order-preparation-panel-copy"><span class="order-preparation-kicker">SEGUIMIENTO DE PREPARACIÓN</span><strong>Pedidos en tiempo real</strong><small id="orderPrepMessage" role="status">${E(message)}</small></div><div class="order-preparation-controls"><button type="button" class="btn secondary" id="orderPrepRefresh" ${allBranches?'disabled':''}>Actualizar pedidos</button><button type="button" class="btn secondary" id="orderPrepHere" disabled>TV aquí</button><button type="button" class="btn primary" id="orderPrepTv" disabled>▣ Pantalla clientes</button></div></section>`;}
    function paint(){
      if(!panel?.isConnected)return;
      $('#orderPrepMessage',panel).textContent=message;
      $('#orderPrepHere',panel).disabled=!available||pending;
      $('#orderPrepTv',panel).disabled=!available||pending;
    }
    function record(row){return available?rows.get(row.id):null;}
    function badge(row){
      if(row.document_type!=='ORDER'||row.status!=='POSTED')return '';
      const r=record(row),state=r?.state;
      return `<small class="order-prep-tag ${state?'order-prep-'+state.toLowerCase():'order-prep-untracked'}">${E(state?titles[state]:r?'Sin seguimiento':'Preparación no verificada')}</small>`;
    }
    function action(row){
      if(row.document_type!=='ORDER'||row.status!=='POSTED'||!canAdvance()||allBranches)return '';
      const r=record(row);if(!r||r.state==='DELIVERED')return '';
      const next=stages[stages.indexOf(r.state)+1];
      return next?`<button type="button" class="btn ${next==='READY'?'primary':'secondary'} small order-prep-action" data-prep-id="${E(row.id)}" data-prep-next="${next}" ${pending?'disabled':''}>${buttons[next]}</button>`:'';
    }
    function bindRows(){
      if(!panel?.isConnected)return;
      $$('[data-prep-id]').forEach(b=>b.onclick=async()=>{
        if(!available||pending||!isCurrent()||!canAdvance())return;
        const row=rows.get(b.dataset.prepId),next=b.dataset.prepNext;
        if(!row||stages[stages.indexOf(row.state)+1]!==next)return;
        pending=true;A.setBusy(b,true,'Guardando…');paint();
        $$('[data-prep-id]').forEach(x=>x.disabled=true);
        try{
          const r=await A.erpCall('orders.preparation.advance',{...guard.scope,id:row.id,previous:row.state,next});
          if(!isCurrent())return;
          const [saved]=validRows([r.row]);if(!saved||saved.state!==next||saved.id!==row.id)throw new Error('No se confirmó el cambio.');
          rows.set(saved.id,saved);A.toast('Pedido '+saved.number+' · '+titles[saved.state]);
        }catch(e){
          // Una respuesta no confirmada no significa que el cambio falló: invalidar
          // el modelo y volver a consultar antes de habilitar cualquier reintento.
          if(isCurrent()){available=false;message='Verificando el estado después de un cambio no confirmado…';A.toast(A.errorText(e)||'No se confirmó el cambio. Se verificará el estado.',true);}
        }finally{
          pending=false;
          if(isCurrent()){paint();drawFn?.();await load(true);}
        }
      });
    }
    async function load(force=false){
      if(!isCurrent()||pending)return;
      pending=true;paint();
      const previous=JSON.stringify([...rows]),previousAvailable=available;
      try{
        const r=await A.erpCall('orders.preparation.list',guard.scope);
        if(!isCurrent())return;
        if(!Array.isArray(r.rows)||!validDate(r.verified_at))throw new Error('Preparación no verificada');
        rows=new Map(validRows(r.rows).map(x=>[x.id,x]));available=true;
        message=canAdvance()?'Avanza los pedidos confirmados. La pantalla muestra solo folio y etapas.':'Consulta los estados y abre la pantalla. Tu perfil no modifica pedidos.';
      }catch(e){if(isCurrent()){available=false;message=friendly(e);}}
      finally{pending=false;if(isCurrent()){paint();if(force||previous!==JSON.stringify([...rows])||available!==previousAvailable)drawFn?.();}}
    }
    function mount(draw){
      panel=$('#orderPreparationPanel');drawFn=draw;if(!panel||allBranches)return;
      $('#orderPrepRefresh',panel).onclick=()=>A.render();
      $('#orderPrepHere',panel).onclick=()=>{if(available&&isCurrent())openHere(A,guard);};
      $('#orderPrepTv',panel).onclick=()=>{if(available&&isCurrent())openPopup(A,guard);};
      load(true);timer=setInterval(()=>{if(!isCurrent()){clearInterval(timer);return;}if(!document.hidden)load();},8000);
    }
    return {markup,badge,action,bindRows,mount};
  }

  function openHere(A,guard){
    const existing=$('.order-tv-overlay');if(existing)return;
    const overlay=document.createElement('div');
    overlay.className='order-tv-overlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Pantalla de preparación de pedidos');
    document.body.append(overlay);const previous=document.activeElement;
    let watch=null;
    const handle=mountDisplay(overlay,{read:guard.read,exit:()=>{clearInterval(watch);handle.dispose();overlay.remove();previous?.focus?.();}});
    watch=setInterval(()=>{if(!overlay.isConnected){clearInterval(watch);handle.dispose();return;}if(!guard.matches()){clearInterval(watch);handle.invalidate('La sesión, empresa o sucursal cambió. Abre una pantalla nueva desde Pedidos.');}},750);
    $('.order-tv-exit',overlay)?.focus();
  }
  function openPopup(A,guard){
    // El lanzador nativo Windows puede bloquear ventanas secundarias. En su caso
    // usa TV aquí, o abre la versión web en un navegador del segundo monitor.
    if(window.SiasDesktop?.isDesktop||!/^https?:$/.test(location.protocol)){openHere(A,guard);return;}
    let child;
    try{child=window.open(new URL('pedidos-tv.html',location.href).href,'_blank','popup,width=1366,height=768');}catch{}
    if(!child){A.toast('El navegador bloqueó la ventana secundaria. Usa Permitir ventanas emergentes para abrir la TV en otro monitor.');openHere(A,guard);return;}
    const origin=location.origin;
    let closed=false,inFlight=false;
    const send=(type,request,payload={})=>{if(!closed&&!child.closed)child.postMessage({channel:'SIAS_ORDER_TV_V1',type,request,...payload},origin);};
    const receive=async e=>{
      if(closed||e.origin!==origin||e.source!==child||e.data?.channel!=='SIAS_ORDER_TV_V1'||e.data?.type!=='READ'||!/^[a-z0-9-]{10,80}$/i.test(String(e.data?.request||'')))return;
      const request=e.data.request;
      if(inFlight){send('ERROR',request,{message:'Actualización en curso. Espera el próximo intento.'});return;}
      inFlight=true;
      try{
        const snapshot=await guard.read();
        // read() valida el contexto antes Y después de esperar al servidor.
        if(!guard.matches())throw new Error('Contexto de sesión cambiado.');
        send('DATA',request,{snapshot:safeSnapshot(snapshot)});
      }catch(e){send('ERROR',request,{message:guard.matches()?'No se pudo verificar el estado de los pedidos.':'La sesión, empresa o sucursal cambió. Cierra esta pantalla y vuelve a abrirla.'});}
      finally{inFlight=false;}
    };
    window.addEventListener('message',receive);
    const watch=setInterval(()=>{
      if(child.closed){closed=true;clearInterval(watch);window.removeEventListener('message',receive);return;}
      // El cierre de sesión o cambio de sucursal invalida de inmediato (no al
      // siguiente polling), elimina tarjetas y cancela cualquier aviso pendiente.
      if(!guard.matches()){send('INVALIDATE','',{message:'La sesión, empresa o sucursal cambió. Abre una pantalla nueva desde Pedidos.'});closed=true;clearInterval(watch);window.removeEventListener('message',receive);}
    },750);
    A.toast('Pantalla de clientes abierta. Muévela al monitor o TV y activa pantalla completa y voz.');
  }
  function popup(){
    // sessionStorage puede clonarse al abrir una ventana. La pantalla jamás usa
    // el token del ERP; se borra solo en esta pestaña (no en la sesión principal).
    try{sessionStorage.removeItem('sias_token');}catch{}
    const root=$('#orderTvRoot');if(!root)return;
    const parent=window.opener,origin=location.origin;
    let request=null,rejectPending=null,timer=null,invalid=false,handle=null;
    const read=()=>new Promise((resolve,reject)=>{
      if(invalid||!parent||parent.closed||!/^https?:$/.test(location.protocol)){reject(new Error('Abre Pantalla clientes desde el módulo Pedidos de una sesión ERP autorizada.'));return;}
      request=globalThis.crypto?.randomUUID?.()||('req-'+Date.now()+'-'+Math.random().toString(36).slice(2));
      const expected=request;
      const listener=e=>{
        if(e.source!==parent||e.origin!==origin||e.data?.channel!=='SIAS_ORDER_TV_V1'||e.data?.request!==expected)return;
        clearTimeout(timer);window.removeEventListener('message',listener);rejectPending=null;
        if(e.data.type==='DATA'){try{resolve(safeSnapshot(e.data.snapshot));}catch(err){reject(err);}}
        else reject(new Error(e.data.message||'No se confirmó la actualización.'));
      };
      rejectPending=()=>{clearTimeout(timer);window.removeEventListener('message',listener);reject(new Error('La sesión cambió.'));};
      window.addEventListener('message',listener);
      timer=setTimeout(()=>{window.removeEventListener('message',listener);rejectPending=null;reject(new Error('No hay respuesta de la sesión ERP.'));},12000);
      parent.postMessage({channel:'SIAS_ORDER_TV_V1',type:'READ',request},origin);
    });
    const invalidate=e=>{
      if(e.source===parent&&e.origin===origin&&e.data?.channel==='SIAS_ORDER_TV_V1'&&e.data?.type==='INVALIDATE'){
        invalid=true;rejectPending?.();handle?.invalidate(e.data.message||'La sesión cambió.');
      }
    };
    window.addEventListener('message',invalidate);
    handle=mountDisplay(root,{read,exit:()=>{handle.dispose();window.close();root.innerHTML='<div class="order-tv-closed">Pantalla cerrada. Cierra esta pestaña.</div>';}});
    window.addEventListener('beforeunload',()=>{handle.dispose();window.removeEventListener('message',invalidate);rejectPending?.();});
  }

  const time=v=>validDate(v)?new Intl.DateTimeFormat('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v)):'';
  function mountDisplay(root,{read,exit}){
    let disposed=false,invalid=false,pollTimer=null,pageTimer=null,pending=false,voice=false,voiceProblem=false,wasSuccessful=false,lastVerified=0,lastRows=new Map(),rows=[],page=0,hasMore=false,total=0;
    const synth=window.speechSynthesis,supported=!!(synth&&window.SpeechSynthesisUtterance);
    const announced=new Set();
    try{for(const k of JSON.parse(sessionStorage.getItem('sias.order.tv.announced')||'[]'))announced.add(k);}catch{}
    root.innerHTML=`<main class="order-tv-main"><header class="order-tv-top"><div class="order-tv-brand"><img src="siascloud-icon-192.png" alt=""><div><span>SIASCLOUD ERP</span><h1>Estado de pedidos</h1><p>Sigue el avance y retira cuando esté listo.</p></div></div><div class="order-tv-tools"><button type="button" class="order-tv-sound">${supported?'♪ Activar avisos de voz':'Voz no disponible'}</button><button type="button" class="order-tv-full">⛶ Pantalla completa</button><button type="button" class="order-tv-exit">Salir</button></div></header><div class="order-tv-status"><span class="order-tv-connection" role="status">Conectando con Pedidos…</span><span class="order-tv-clock">—</span></div><section class="order-tv-grid" aria-live="off"></section><footer class="order-tv-footer"><span class="order-tv-page"></span><span>Solo número de pedido y estado · actualización automática</span></footer></main>`;
    const main=$('.order-tv-main',root),grid=$('.order-tv-grid',root),conn=$('.order-tv-connection',root),clock=$('.order-tv-clock',root),pageEl=$('.order-tv-page',root),sound=$('.order-tv-sound',root),full=$('.order-tv-full',root);
    sound.disabled=!supported;
    const clearVoice=()=>{if(supported)try{synth.cancel();}catch{}};
    const speak=(message)=>{
      if(!voice||disposed||invalid)return;
      try{
        const u=new SpeechSynthesisUtterance(message);
        const voices=synth.getVoices?.()||[];
        const v=voices.find(x=>x.lang?.toLowerCase()==='es-cl')||voices.find(x=>x.lang?.toLowerCase().startsWith('es'));
        if(v)u.voice=v;u.lang=v?.lang||'es-CL';u.rate=0.95;
        u.onerror=()=>{voiceProblem=true;sound.textContent='♪ Verificar sonido';};
        synth.speak(u);
      }catch{voiceProblem=true;sound.textContent='♪ Verificar sonido';}
    };
    sound.onclick=()=>{
      if(!supported||invalid)return;
      if(voice&&!voiceProblem){voice=false;clearVoice();sound.textContent='♪ Activar avisos de voz';sound.setAttribute('aria-pressed','false');return;}
      voice=true;voiceProblem=false;sound.textContent='♪ Voz activada';sound.setAttribute('aria-pressed','true');
      speak('Avisos de pedidos activados.');
    };
    full.onclick=async()=>{
      try{if(document.fullscreenElement)await document.exitFullscreen();else await main.requestFullscreen();}
      catch{full.textContent='Maximiza la ventana (F11)';}
    };
    $('.order-tv-exit',root).onclick=exit;
    const pageSize=()=>innerWidth<690?2:innerWidth<1100?4:6;
    const orderPriority={READY:0,PREPARING:1,RECEIVED:2,DELIVERED:3};
    const sortRows=()=>rows.slice().sort((a,b)=>orderPriority[a.state]-orderPriority[b.state]||String(a.received_at||'').localeCompare(String(b.received_at||''))||String(a.id).localeCompare(String(b.id)));
    const stageTime=(r,i)=>[r.received_at,r.started_at,r.ready_at,r.delivered_at][i];
    function render(){
      if(disposed||invalid)return;
      const visible=sortRows(),size=pageSize(),pages=Math.max(1,Math.ceil(visible.length/size));
      page%=pages;
      const show=visible.slice(page*size,(page+1)*size);
      grid.dataset.rows=show.length&&show.length<=Math.max(1,size/2)?'1':'2';
      grid.innerHTML=show.map(r=>{
        const index=stages.indexOf(r.state);
        return `<article class="order-tv-card order-tv-${r.state.toLowerCase()}"><div class="order-tv-card-head"><div><span>PEDIDO</span><strong>${E(r.number)}</strong></div><span class="order-tv-stage-badge">${E(titles[r.state])}</span></div><ol class="order-tv-track" aria-label="Etapas de preparación">${stages.map((stage,i)=>`<li class="${i<index?'complete':i===index?'current':'waiting'}"${i===index?' aria-current="step"':''}><span class="order-tv-step-dot">${i<index?'✓':i+1}</span><span class="order-tv-step-label">${E(['Recibido','Preparando','Listo','Entregado'][i])}</span><small>${E(time(stageTime(r,i)))}</small></li>`).join('')}</ol></article>`;
      }).join('')||'<div class="order-tv-empty"><span>✓</span><h2>No hay pedidos en seguimiento</h2><p>Los pedidos confirmados aparecerán aquí al iniciar su seguimiento.</p></div>';
      pageEl.textContent=visible.length?`${visible.length} pedido${visible.length===1?'':'s'} · página ${page+1}/${pages}${hasMore?' · se muestran '+visible.length+' de '+total:''}`:'Sin pedidos activos';
    }
    const announce=(r)=>{
      if(!voice||!validDate(r.ready_at))return false;
      const key=r.id+'|'+r.ready_at;if(announced.has(key))return false;
      announced.add(key);
      try{sessionStorage.setItem('sias.order.tv.announced',JSON.stringify([...announced].slice(-2000)));}catch{}
      speak('Atención. El pedido '+r.number.replace(/[-_/]+/g,' ')+' está listo para retirar.');
      return true;
    };
    function disconnected(message){
      rows=[];grid.innerHTML=`<div class="order-tv-empty order-tv-offline"><span>!</span><h2>Estado no disponible</h2><p>${E(message||'No hay conexión. Espera una actualización confirmada.')}</p></div>`;
      conn.textContent='Sin actualización confirmada';conn.classList.remove('connected');pageEl.textContent='Mostrando sin datos hasta verificar la conexión';clock.textContent=lastVerified?'Última conexión: '+time(new Date(lastVerified).toISOString()):'—';clearVoice();
    }
    async function poll(){
      if(disposed||invalid||pending)return;
      pending=true;
      try{
        const s=safeSnapshot(await read());if(disposed||invalid)return;
        const now=Date.parse(s.verified_at);if(wasSuccessful&&now<lastVerified)throw new Error('La actualización es anterior a la última recibida.');
        const current=s.rows.filter(r=>stages.includes(r.state));
        let newlyAnnounced=false;
        if(wasSuccessful)for(const r of current){
          // Al iniciar la TV (incluido refrescar), los pedidos ya listos son
          // línea base; no volver a llamar. Durante la sesión solo se anuncia
          // una transición confirmada a READY, incluida una llegada entre polls.
          if(r.state!=='READY'||!validDate(r.ready_at))continue;
          const prior=lastRows.get(r.id),newTransition=prior?['RECEIVED','PREPARING'].includes(prior.state):Date.parse(r.ready_at)>lastVerified;
          if(newTransition&&announce(r))newlyAnnounced=true;
        }
        lastRows=new Map(current.map(r=>[r.id,r]));lastVerified=now;wasSuccessful=true;
        rows=current;hasMore=s.has_more;total=s.screen_count;if(newlyAnnounced)page=0;
        conn.textContent='Conectado · datos confirmados';conn.classList.add('connected');clock.textContent='Actualizado '+time(s.verified_at);render();
      }catch(e){if(!disposed&&!invalid)disconnected(e?.message||'No hay conexión.');}
      finally{pending=false;if(!disposed&&!invalid)pollTimer=setTimeout(poll,5000);}
    }
    const onResize=()=>{if(wasSuccessful&&conn.classList.contains('connected'))render();};
    window.addEventListener('resize',onResize);
    pageTimer=setInterval(()=>{if(conn.classList.contains('connected')&&rows.length>pageSize()){page++;render();}},11000);
    const onKey=e=>{if(e.key==='Escape'&&!document.fullscreenElement&&root.classList.contains('order-tv-overlay'))exit();};
    document.addEventListener('keydown',onKey);
    const dispose=()=>{disposed=true;clearTimeout(pollTimer);clearInterval(pageTimer);clearVoice();window.removeEventListener('resize',onResize);document.removeEventListener('keydown',onKey);if(document.fullscreenElement===main)document.exitFullscreen().catch(()=>{});};
    const invalidate=message=>{invalid=true;clearTimeout(pollTimer);clearInterval(pageTimer);disconnected(message);sound.disabled=true;};
    poll();
    return {dispose,invalidate};
  }
  window.SiasOrderPreparation={staff,popup,mountDisplay};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{if($('#orderTvRoot'))popup();});
  else if($('#orderTvRoot'))popup();
})();
