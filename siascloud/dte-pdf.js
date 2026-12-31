/* Impresión DTE. A4 usa el PDF oficial; térmico usa /wsds/getticket del mismo DTE de Facturacion.cl. */
(()=>{
 'use strict';
 let A;let jobSequence=0;const activeUrls=new Set(),pendingEmissions=new Map();
 function progressStart(label='Emitiendo documento tributario…'){
  let host=document.querySelector('[data-dte-progress-overlay]');
  if(!host){host=document.createElement('div');host.setAttribute('data-dte-progress-overlay','');host.className='dte-progress-overlay';host.innerHTML='<div class="dte-progress-card" role="status" aria-live="polite"><div class="dte-progress-title">Procesando documento</div><div class="dte-progress-text"></div><div class="dte-progress-track"><i></i></div><small>No cierres esta ventana. SiasCloud está procesando el documento tributario.</small></div>';document.body.appendChild(host);}
  host.hidden=false;host.classList.add('active');const text=host.querySelector('.dte-progress-text'),bar=host.querySelector('.dte-progress-track i');text.textContent=label;let value=8;bar.style.width=value+'%';clearInterval(host._timer);host._timer=setInterval(()=>{value=Math.min(90,value+(value<55?7:value<78?3:1));bar.style.width=value+'%';},260);return host;
 }
 function progressStep(host,label,value){if(!host)return;const text=host.querySelector('.dte-progress-text'),bar=host.querySelector('.dte-progress-track i');if(text&&label)text.textContent=label;if(bar&&value!=null)bar.style.width=Math.max(0,Math.min(100,value))+'%';}
 function progressDone(host,label='Documento listo para abrir'){
  if(!host)return;clearInterval(host._timer);progressStep(host,label,100);setTimeout(()=>{host.classList.remove('active');host.hidden=true;},320);
 }
 function progressFail(host,label='No se pudo completar la emisión'){
  if(!host)return;clearInterval(host._timer);progressStep(host,label,100);host.classList.add('error');setTimeout(()=>{host.classList.remove('active','error');host.hidden=true;},1100);
 }
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function view(options={}){
  const host=document.createElement('section');host.className='sias-print-job';
  host.innerHTML='<div data-print-info hidden><div class="sias-print-heading"><strong></strong><button type="button" class="icon-btn" data-pdf-close aria-label="Cerrar aviso de impresión">×</button></div><p data-pdf-status role="status"></p><div class="sias-print-actions"><button type="button" class="btn secondary small" data-pdf-print hidden>Reimprimir</button><button type="button" class="btn secondary small" data-pdf-retry hidden>Consultar documento</button><button type="button" class="btn secondary small" data-pdf-refresh hidden>Actualizar PDF</button><button type="button" class="btn small sias-wa-history" data-pdf-share hidden>WhatsApp</button><a class="btn secondary small" data-pdf-download hidden download="Documento.pdf">PDF</a></div></div><iframe data-sias-print-frame tabindex="-1" aria-hidden="true"></iframe>';
  host.querySelector('strong').textContent=options.title||'Documento';
  const frame=host.querySelector('iframe');frame.title=options.title||'Documento para imprimir';
  const v={id:++jobSequence,popup:null,host,frame,company:A.state.me?.companyId,branch:A.state.me?.branchId,token:A.state.token,shareContext:window.SiasDocumentWhatsApp?.context(),autoPrint:options.autoPrint!==false,directPrint:options.autoPrint===true&&options.directPrint!==false&&window.SiasPaperUI?.directEnabled(A.state.me)===true,user:A.state.me?.user?.id,printRequested:false,ready:false,discarded:false,nativePdf:false,pdfBytes:null,pdfName:'Documento.pdf'};
  host.querySelector('[data-pdf-close]').onclick=()=>host.querySelector('[data-print-info]').hidden=true;
  host.querySelector('[data-pdf-print]').onclick=()=>{
   if(v.viewerEntry&&window.SiasDocumentViewer){
    window.SiasDocumentViewer.open(v.viewerEntry);return;
   }
   if(v.pdfUrl&&window.SiasDocumentViewer){
    window.SiasDocumentViewer.open({url:v.pdfUrl,kind:'pdf',title:v.pdfName,downloadName:v.pdfName,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning});return;
   }
   requestPrint(v,frame.contentWindow,true);
  };
  document.body.appendChild(host);
  v.cleanupTimer=setTimeout(()=>discard(v),900000);
  return v;
 }
 function message(v,text,reveal=false){if(v.discarded)return;v.host.querySelector('[data-pdf-status]').textContent=text;if(reveal)v.host.querySelector('[data-print-info]').hidden=false;}
 function release(url){if(activeUrls.delete(url))URL.revokeObjectURL(url);}
 function assertContext(v){if(v.company!==A.state.me?.companyId||v.token!==A.state.token)throw new Error('La sesión o la empresa activa cambió. Abre el documento nuevamente.');}
 function discard(v){if(!v||v.discarded)return;v.discarded=true;clearTimeout(v.cleanupTimer);clearTimeout(v.noticeTimer);if(v.pdfUrl)release(v.pdfUrl);v.host.remove();}
 function openPdfNative(v){
  if(!v.pdfUrl) return false;
  if(window.SiasDocumentViewer){
   return window.SiasDocumentViewer.open({url:v.pdfUrl,kind:'pdf',title:v.pdfName,downloadName:v.pdfName,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning});
  }
  const link=v.host.querySelector('[data-pdf-download]');
  if(link){link.hidden=false;link.textContent='Guardar PDF';}
  return false;
 }
 function requestPrint(v,target,manual=false){
  if(v.discarded||!v.ready||!target||(!manual&&(!v.autoPrint||v.printRequested)))return;
  try{
   assertContext(v);v.printRequested=true;
   const btn=v.host.querySelector('[data-pdf-print]');btn.hidden=false;btn.textContent='Reimprimir';
   // Nunca asignar onafterprint ni leer/escribir propiedades del visor PDF externo.
   // En documentos HTML propios, print() funciona directamente. En el PDF oficial,
   // Chrome puede aislar el visor: si lo hace, se abre el mismo Blob en el visor nativo.
   target.focus();target.print();
   v.host.querySelector('[data-print-info]').hidden=false;
   clearTimeout(v.noticeTimer);v.noticeTimer=setTimeout(()=>{if(!v.discarded)v.host.querySelector('[data-print-info]').hidden=true;},12000);
  }
  catch(error){
   v.printRequested=false;
   if(v.pdfUrl&&openPdfNative(v)){
    message(v,'PDF oficial abierto. Usa Imprimir en el visor del navegador.',true);
    return;
   }
   message(v,'Documento listo. Pulsa Imprimir para continuar.',true);
   const btn=v.host.querySelector('[data-pdf-print]');btn.hidden=false;btn.textContent='Imprimir';
   console.warn('[SiasCloud print] El navegador bloqueó la impresión automática:',error);
  }
 }
 // El documento ya está preparado. El iframe de impresión no muestra el visor
 // integrado. No se intenta suprimir el diálogo del sistema ni seleccionar
 // una impresora por JavaScript; tampoco se intenta imprimir dos veces.
 let directTail=Promise.resolve();
 function directAllowed(v){return !v.discarded&&v.company===A.state.me?.companyId&&v.branch===A.state.me?.branchId&&v.user===A.state.me?.user?.id&&v.token===A.state.token&&window.SiasPaperUI?.directEnabled(A.state.me)===true;}
 function directHtml(v,entry){
  if(v.directJob)return v.directJob;
  v.viewerEntry={...entry,autoPrintKey:null,autoPrintAllowed:null};v.ready=true;
  const run=async()=>{
   let iframe,invoked=false;
   try{
    if(!directAllowed(v))throw Error('Cambió el contexto o la preferencia de impresión.');
    iframe=document.createElement('iframe');iframe.setAttribute('data-sias-printout-frame','');iframe.setAttribute('aria-hidden','true');iframe.tabIndex=-1;
    iframe.setAttribute('sandbox','allow-same-origin allow-modals');
    iframe.style.cssText='position:fixed;left:-12000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none';
    const loaded=new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('No se terminó de cargar el documento.')),15000);
     iframe.onload=()=>{if(iframe.contentDocument?.querySelector('meta[name="sias-direct-job"]')?.content!==String(v.id))return;clearTimeout(timer);resolve();};
    });
    iframe.srcdoc=entry.html.replace(/<head>/i,'<head><meta name="sias-direct-job" content="'+v.id+'">');
    document.body.appendChild(iframe);await loaded;
    const doc=iframe.contentDocument,win=iframe.contentWindow;
    if(!doc||!win)throw Error('Documento no disponible.');
    let timer;try{await Promise.race([Promise.all([doc.fonts?.ready||Promise.resolve(),...Array.from(doc.images).map(img=>img.decode?img.decode():Promise.resolve())]),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('El documento no terminó de preparar sus imágenes.')),10000);})]);}finally{clearTimeout(timer);}
    if(!directAllowed(v))throw Error('Cambió la sesión o la preferencia.');
    v.printRequested=true;invoked=true;win.print();
    // En Chrome/Edge print puede devolver antes de terminar el spooler.
    // No declarar una impresión física confirmada ni eliminar el documento de inmediato.
    setTimeout(()=>iframe.remove(),120000);
    A.toast('Orden de impresión solicitada · '+entry.title);return true;
   }catch(error){
    if(iframe)iframe.remove();
    if(directAllowed(v)&&window.SiasDocumentViewer){
     window.SiasDocumentViewer.open({...v.viewerEntry,warning:invoked?'Comprueba si salió el documento antes de volver a imprimir.':'No se pudo iniciar Print Out. Usa Imprimir en esta vista.'});
    }
    A.toast(invoked?'Comprueba la impresora antes de repetir. No se volverá a emitir.':'No se pudo iniciar la impresión directa. Consulta el documento ya registrado.',true);
    return false;
   }
  };
  v.directJob=directTail.then(run,run);directTail=v.directJob.catch(()=>false);return v.directJob;
 }
 function showHtml(html,v,caption='Documento listo'){
  assertContext(v);if(v.discarded)return false;
  const frame=v.frame;v.ready=false;
  // El visor aporta la única barra de acciones; se oculta la del HTML embebido.
  const previewHtml=html.replace(/<\/head>/i,'<style id="sias-preview-toolbar">body>.toolbar{display:none!important}</style></head>');
  if(v.directPrint)return directHtml(v,{html:previewHtml,kind:'html',title:caption,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning});
  const loadInternal=()=>{
   frame.onload=()=>{if(v.discarded||frame.contentDocument?.querySelector('meta[name="sias-print-job"]')?.content!==String(v.id))return;v.ready=true;requestPrint(v,frame.contentWindow);};
   frame.removeAttribute('src');frame.srcdoc=html.replace(/<head>/i,`<head><meta name="sias-print-job" content="${v.id}">`);
  };
  const loadViewer=()=>{
   if(!window.SiasDocumentViewer){loadInternal();return;}
   v.viewerEntry={html:previewHtml,kind:'html',title:caption,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning};
   window.SiasDocumentViewer.open(v.viewerEntry);
   v.ready=true;message(v,caption+' · vista previa dentro de SiasCloud');
  };
  v.host.querySelector('[data-pdf-download]').hidden=true;
  v.host.querySelector('[data-pdf-refresh]').hidden=true;
  v.host.querySelector('[data-pdf-retry]').hidden=true;
  if(window.SiasDesktop?.isDesktop){
   const fileName=(caption||'Documento').replace(/[\/:*?"<>|]+/g,'_')+'.html';
   window.SiasDesktop.openHtml(previewHtml,fileName,{title:caption,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning}).then(opened=>{
    if(opened){v.ready=true;v.viewerEntry=window.SiasDocumentViewer?.current||null;message(v,caption+' · vista previa dentro de SiasCloud');}
    else loadViewer();
   }).catch(error=>{
    console.warn('[SiasCloud Desktop] Usando visor HTML integrado:',error);
    loadViewer();
   });
   return true;
  }
  loadViewer();return true;
 }
 async function preferred(dte={}){try{const r=await A.erpCall('printing.config.get'),f=r.formats||{},type=String(dte.document_type||'');return f.tributary?.[type]||(A.state.route==='pos'?(f.defaults?.pos||'80MM'):(f.defaults?.tributary||'A4'));}catch{try{const r=await A.erpCall('billing.config.get'),c=r.config||{};return A.state.route==='pos'?(c.pos_dte_print_format||'80MM'):(c.dte_print_format||'A4');}catch{return 'A4';}}}
 const cedibleEligible=d=>d?.status==='EMITIDO'&&[33,34,52].includes(Number(d.document_type))&&d.provider!=='SII_PROPIO'&&Number(d.folio)>0;
 function pdfCaption(dte,copy=false){return copy?`Copia ${Number(dte.document_type)===52?'cedible con su factura':'cedible'} · DTE ${dte.document_type} · folio ${dte.folio} · ${dte.environment||''}`:`DTE A4 oficial · folio ${dte.folio||'confirmado'} · Teléfono de emisión: ${dte.recipient_phone||'Sin registro'}`;}
 async function refreshA4(dte,v,button){
  if(button.disabled)return;button.disabled=true;message(v,'Actualizando el PDF oficial del mismo folio…');
  try{await showA4(dte,v,true);}catch(error){message(v,A.errorText(error));}finally{button.disabled=false;}
 }
 async function showA4(dte,v,refresh=false,prepared=null){
  // Reintentos breves: máximo 450 ms adicionales. Si Facturacion.cl aún no tiene el PDF,
  // no frenamos la caja; el usuario puede actualizar el mismo folio sin volver a emitir.
  for(let attempt=0;attempt<3;attempt++){
   if(v.discarded)return false;
   try{assertContext(v);message(v,`DTE emitido · folio ${dte.folio||'confirmado'}. Preparando A4 oficial…`);const r=prepared||await A.erpCall('billing.pdf',{id:dte.id,...(refresh?{refresh:true}:{}),...(v.cedibleCopy?{cedible:true}:{})});assertContext(v);if(v.cedibleCopy&&(r.copy!=='CEDIBLE'||r.document?.id!==dte.id||r.document?.status!=='EMITIDO'||![33,34,52].includes(Number(r.document?.document_type))||!Number(r.document?.folio)))throw new Error('No se confirmó la copia cedible. Actualiza el TS B28.34 y revisa Facturacion.cl.');if(v.directPrint&&(!r.document||r.document.id!==dte.id||r.document.status!=='EMITIDO'||!Number(r.document.folio)||(dte.folio&&!sameDte(r,dte))))throw Error('No se confirmó el PDF del mismo DTE.');if(r.html){v.share=null;v.host.querySelector('[data-pdf-share]').hidden=true;return showHtml(r.html,v,'DTE '+(dte.folio||'')+' · A4');}Object.assign(dte,r.document||{});v.cedibleAction=!v.cedibleCopy&&cedibleEligible(dte)?()=>openCedible(dte.id):null;v.bothAction=!v.cedibleCopy&&cedibleEligible(dte)?()=>openBoth(dte.id):null;
    const base64=String(r.pdf_base64||'').replace(/^data:application\/pdf;base64,/i,'').replace(/\s/g,'');if(base64.length>41943040)throw new Error('El PDF supera el tamaño admitido.');const raw=atob(base64);if(!raw.startsWith('%PDF-'))throw new Error('El proveedor devolvió un PDF inválido.');
    const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));activeUrls.add(url);
    const frame=v.frame,link=v.host.querySelector('[data-pdf-download]'),fileName=v.cedibleCopy?'DTE_'+dte.document_type+'_'+dte.folio+'_CEDIBLE.pdf':'DTE_'+(dte.folio||'emitido')+'.pdf';v.ready=false;
    v.pdfBytes=bytes;v.pdfName=fileName;v.nativePdf=false;
    if(v.directPrint&&!refresh){
     if(v.pdfUrl)release(v.pdfUrl);v.pdfUrl=url;setTimeout(()=>release(url),900000);
     try{
      // La representación impresa proviene exclusivamente del PDF oficial.
      if(r.document?.id!==dte.id||r.document?.status!=='EMITIDO'||!Number(r.document?.folio))throw Error('DTE no confirmado');
      const html=await consecutivePages(bytes,Infinity);assertContext(v);
      return await directHtml(v,{html,kind:'html',title:pdfCaption(dte,v.cedibleCopy),downloadName:fileName,share:v.share,cedible:v.cedibleAction,both:v.bothAction});
     }catch(error){
      if(directAllowed(v)){window.SiasDocumentViewer.open({url,kind:'pdf',title:pdfCaption(dte,v.cedibleCopy),downloadName:fileName,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:'Print Out no disponible. Usa Imprimir en el visor del PDF oficial.'});A.toast('El DTE fue emitido. Revisa la impresión del mismo folio.',true);}
      return false;
     }
    }
    let nativeOpened=false;
    if(window.SiasDesktop?.isDesktop){
     try{nativeOpened=await window.SiasDesktop.openPdf(bytes,fileName,{title:pdfCaption(dte,v.cedibleCopy),share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning});v.nativePdf=!!nativeOpened;}
     catch(error){console.warn('[SiasCloud Desktop] No se pudo usar archivo local, abriendo PDF dentro del ERP:',error);}
    }
    let viewerOpened=!!nativeOpened;
    if(!viewerOpened&&window.SiasDocumentViewer){
     viewerOpened=window.SiasDocumentViewer.open({url,kind:'pdf',title:pdfCaption(dte,v.cedibleCopy),downloadName:fileName,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning});
    }
    v.viewerEntry=viewerOpened?(window.SiasDocumentViewer?.current||{url,kind:'pdf',title:pdfCaption(dte,v.cedibleCopy),downloadName:fileName,share:v.share,cedible:v.cedibleAction,both:v.bothAction,warning:v.warning}):null;
    frame.onload=()=>{if(v.discarded)return;v.ready=true;if(!viewerOpened)requestPrint(v,frame.contentWindow);};
    frame.removeAttribute('srcdoc');
    if(viewerOpened){frame.removeAttribute('src');v.ready=true;}else{frame.src=url;}
    link.href=url;link.download=fileName;link.hidden=false;
    v.host.querySelector('[data-pdf-retry]').hidden=true;
    message(v,viewerOpened?pdfCaption(dte,v.cedibleCopy)+' · vista previa dentro de SiasCloud':pdfCaption(dte,v.cedibleCopy),!viewerOpened);
    const printBtn=v.host.querySelector('[data-pdf-print]');
    if(viewerOpened){printBtn.hidden=false;printBtn.textContent='Ver PDF';}
    const reload=v.host.querySelector('[data-pdf-refresh]');reload.hidden=false;reload.onclick=()=>refreshA4(dte,v,reload);
    if(v.pdfUrl)release(v.pdfUrl);v.pdfUrl=url;setTimeout(()=>release(url),900000);return true;
   }catch(error){if(attempt<2&&/PDF_NO_DISPONIBLE|PDF.*(?:pendiente|no.*disponible)/i.test(error.message)){message(v,'DTE emitido. Sincronizando PDF oficial…');await new Promise(r=>setTimeout(r,150*(attempt+1)));continue;}throw error;}
  }
 }
 function thermalHtml(ticket,format){
  const phone=String(ticket.recipient_phone||'').trim(),digits=phone.replace(/\D/g,''),printed=String(ticket.head_text||'')+' '+String(ticket.foot_text||'');
  const extraPhone=phone&&(!digits||!printed.replace(/\D/g,'').includes(digits))?`<p class="provider recipient-phone">Teléfono: ${safe(phone)}</p>`:'';
  const is58=format==='58MM',paper=is58?'58mm':'80mm',content=is58?'52mm':'72mm',font=is58?'8.4px':'10.5px',company=(A.state.me?.companies||[]).find(c=>c.id===A.state.me?.companyId)||{},logo=(company.show_logo_documents!==false&&company.logo_url)?company.logo_url:'';return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DTE ${safe(ticket.folio||'')} · ${paper}</title><style>@page{size:${paper} auto;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000}body{font-family:"Courier New",monospace}.toolbar{position:sticky;top:0;display:flex;gap:8px;justify-content:center;padding:10px;background:#eef3f9;border-bottom:1px solid #ccd6e2;font:13px system-ui;z-index:2}.toolbar button{border:0;border-radius:8px;padding:9px 14px;background:#1769d2;color:#fff;font-weight:700;cursor:pointer}.ticket{width:${content};margin:0 auto;padding:${is58?'2.5mm 1.5mm 5mm':'3mm 2mm 6mm'};overflow:hidden}.company-logo{display:block;max-width:${is58?'34mm':'48mm'};max-height:${is58?'15mm':'20mm'};object-fit:contain;margin:0 auto 3mm}.provider{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:${font};line-height:1.25}.ted{display:flex;justify-content:center;width:100%;margin:${is58?'3mm':'4mm'} 0}.ted svg{display:block;width:100%;max-width:100%;height:auto}.meta{text-align:center;font:700 ${is58?'7.5px':'9px'} Arial,sans-serif;margin:2mm 0}.warning{font:8px Arial,sans-serif;text-align:center;margin-top:2mm}@media print{.toolbar{display:none}.ticket{margin:0 auto}}</style></head><body><div class="toolbar"><button onclick="window.print()">Imprimir ${paper}</button></div><main class="ticket">${logo?`<img class="company-logo" src="${safe(logo)}" alt="Logotipo de ${safe(company.trade_name||company.legal_name||'empresa')}">`:''}<pre class="provider">${safe(ticket.head_text||'')}</pre>${extraPhone}<div class="ted">${ticket.ted_svg||''}</div><pre class="provider">${safe(ticket.foot_text||'')}</pre><div class="meta">DTE ${safe(ticket.document_type)} · Folio ${safe(ticket.folio)} · ${safe(ticket.environment||'')}</div><div class="warning">Representación térmica del mismo DTE emitido por Facturacion.cl. No genera un nuevo folio.</div></main></body></html>`;}
 async function showThermal(dte,v,format){assertContext(v);message(v,`DTE emitido · folio ${dte.folio||'confirmado'}. Consultando ticket térmico oficial…`);const ticket=await A.erpCall('billing.ticket',{id:dte.id,format});assertContext(v);v.cedibleAction=!ticket.html&&[33,34,52].includes(Number(ticket.document_type))&&Number(ticket.folio)>0?()=>openCedible(dte.id):null;if(ticket.html)return showHtml(ticket.html,v,'DTE '+(dte.folio||'')+' · '+format);return showHtml(thermalHtml(ticket,format),v,`Ticket ${format==='58MM'?'57/58 mm':'80 mm'} · mismo DTE folio ${ticket.folio}`);}
 async function show(dte,v=view(),format){
  if(!dte?.id){message(v,'No se encontró el DTE emitido.',true);return false;}
  if(dte?.status&&dte.status!=='EMITIDO'&&dte.provider!=='SII_PROPIO'){
   message(v,'Sincronizando el estado del DTE con Facturacion.cl…');
   try{const sync=await A.erpCall('billing.reconcile',{id:dte.id});Object.assign(dte,sync.document||{});}
   catch(error){message(v,'No se pudo sincronizar todavía: '+A.errorText(error),true);}
   if(dte.status!=='EMITIDO'){message(v,'La emisión sigue pendiente de confirmación. SiasCloud conservará el mismo intento y no generará otro folio.',true);return false;}
  }
  assertContext(v);
  if(dte.status==='EMITIDO' && dte.provider!=='SII_PROPIO' && !dte.provider_response?.sii_dte_id){
   v.share=()=>window.SiasDocumentWhatsApp.open(dte.id,v.shareContext);
   v.host.querySelector('[data-pdf-share]').hidden=false;
  }
  const selected=(format||await preferred(dte)).toUpperCase();
  if(dte.provider==='SII_PROPIO'||dte.provider_response?.sii_dte_id){const r=await A.erpCall('billing.pdf',{id:dte.id,format:selected});return showHtml(r.html,v,'DTE '+(dte.folio||'')+' · '+selected);}
  try{
   if(selected==='A4')return await showA4(dte,v);
   try{return await showThermal(dte,v,selected==='58MM'?'58MM':'80MM');}
   catch(error){
    const text=String(error?.message||error);
    if(!/TICKET[ _]TERMICO[ _](?:NO[ _]HABILITADO|PDF417[ _]NO[ _]GENERADO)|FETICKET|BETICKET|m[oó]dulo.*(?:no|sin).*(?:habilit|activ)|no.*(?:habilit|activ).*m[oó]dulo/i.test(text))throw error;
    message(v,'El formato térmico no está habilitado. Abriendo el PDF oficial del mismo folio…',true);
    return await showA4(dte,v);
   }
  }catch(error){
   message(v,'El documento ya fue emitido. No se pudo preparar esta impresión: '+A.errorText(error)+'. No se volverá a emitir.',true);
   const retry=v.host.querySelector('[data-pdf-retry]');
   if(retry){retry.hidden=false;retry.onclick=async()=>{A.setBusy?.(retry,true,'Consultando…');try{await show(dte,v,selected);}finally{A.setBusy?.(retry,false);}};}
   return false;
  }
 }
 // Carga diferida y local: no sube documentos ni depende de un CDN.
 let pdfLibJob;
 function pdfLibrary(){
   if(window.PDFLib)return Promise.resolve(window.PDFLib);
   if(!pdfLibJob)pdfLibJob=new Promise((resolve,reject)=>{
     const script=document.createElement('script');script.src=new URL('sias-pdf-lib-1.17.1.min.js?v=B28-38',location.href).href;script.onload=()=>window.PDFLib?resolve(window.PDFLib):reject(new Error('No se cargó la librería local de unión PDF'));script.onerror=()=>reject(new Error('No se cargó la librería local de unión PDF'));document.head.appendChild(script);
   }).catch(e=>{pdfLibJob=null;throw e;});
   return pdfLibJob;
 }
 function validPdfBytes(response){
   const b=String(response?.pdf_base64||'').replace(/^data:application\/pdf;base64,/i,'').replace(/\s/g,'');
   if(b.length>41943040)throw new Error('El PDF supera el tamaño admitido.');
   const raw=atob(b);if(!raw.startsWith('%PDF-'))throw new Error('PDF inválido del proveedor.');
   return Uint8Array.from(raw,c=>c.charCodeAt(0));
 }
 function fileUrl(bytes){const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));activeUrls.add(url);setTimeout(()=>release(url),900000);return url;}
 function sameDte(r,d){
   const x=r?.document;
   return x&&x.id===d.id&&x.status==='EMITIDO'&&Number(x.folio)===Number(d.folio)&&Number(x.document_type)===Number(d.document_type)&&x.environment===d.environment;
 }
 // PDF nativo dentro de un iframe puede no recibir load()/print() en Edge.
 // Renderizar las páginas oficiales en una vista HTML del mismo origen:
 // las copias se ven consecutivas y se imprimen como páginas A4 de un trabajo.
 let renderPdfJob;
 async function consecutivePages(bytes,originalPages){
   const base=new URL('.',location.href);
   if(!renderPdfJob)renderPdfJob=import(new URL('sias-pdfjs-4.10.38.min.js?v=B28-38',base).href).then(lib=>{
     lib.GlobalWorkerOptions.workerSrc=new URL('sias-pdfjs-worker-4.10.38.min.js?v=B28-38',base).href;return lib;
   }).catch(e=>{renderPdfJob=null;throw e;});
   const lib=await renderPdfJob;
   const task=lib.getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true,enableXfa:false});
   let doc;
   try{
     doc=await task.promise;
     if(doc.numPages<1||doc.numPages>30)throw new Error('El paquete excede el límite de la vista de impresión.');
     const images=[];
     // 300 dpi para facturas/timbre. Liberar cada canvas inmediatamente.
     for(let i=1;i<=doc.numPages;i++){
       const page=await doc.getPage(i);
       const viewport=page.getViewport({scale:300/72});
       const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
       if(canvas.width*canvas.height>22000000)throw new Error('Página de tamaño no admitido.');
       const context=canvas.getContext('2d',{alpha:false});
       await page.render({canvasContext:context,viewport,background:'white'}).promise;
       images.push(canvas.toDataURL('image/png'));canvas.width=0;canvas.height=0;page.cleanup();
     }
     return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+(originalPages===Infinity?'Documento oficial':'Original y copia cedible')+'</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#e7edf4}main{display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px}.page-label{width:min(794px,100%);padding:8px 12px;background:#dce8fa;color:#183957;font:700 13px system-ui;border-radius:6px}.sheet{width:min(794px,100%);aspect-ratio:210/297;display:flex;align-items:center;justify-content:center;background:#fff;box-shadow:0 2px 12px #0002;overflow:hidden;break-inside:avoid}.sheet img{width:100%;height:100%;object-fit:contain;display:block}@media print{html,body{background:white!important}main{display:block;padding:0}.page-label{display:none!important}.sheet{width:210mm;height:297mm;aspect-ratio:auto;box-shadow:none;margin:0;break-inside:avoid;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}.sheet img{width:100%;height:100%;object-fit:contain}}</style></head><body><main>'+images.map((src,i)=>'<div class="page-label">'+(originalPages===Infinity?'Página '+(i+1)+' de '+images.length:i<originalPages?'Original · página '+(i+1)+' de '+originalPages:'Cedible · página '+(i-originalPages+1)+' de '+(images.length-originalPages))+'</div><section class="sheet" aria-label="Página '+(i+1)+'"><img alt="Página '+(i+1)+' del documento oficial" src="'+src+'"></section>').join('')+'</main></body></html>';
   }finally{if(doc)await doc.destroy().catch(()=>{});else await task.destroy().catch(()=>{});}
 }
 async function prepareBoth(dte,v,autoPrintBoth=false,preparedOriginal=null){
   let original=preparedOriginal;
   try{
     assertContext(v);
     if(!cedibleEligible(dte))throw new Error('Documento aún no confirmado');
     message(v,'Preparando el original oficial de la factura…');
     const libPromise=pdfLibrary();
     // Evitar una promesa sin tratamiento si la primera consulta al proveedor falla.
     libPromise.catch(()=>{});
     original=original||await A.erpCall('billing.pdf',{id:dte.id});assertContext(v);
     if(!sameDte(original,dte))throw new Error('El original no coincide con la emisión.');
     const a=validPdfBytes(original);
     message(v,'Solicitando copia cedible del mismo folio…');
     // Secuencial: el servidor puede comparar la copia con el original ya almacenado.
     const copy=await A.erpCall('billing.pdf',{id:dte.id,cedible:true});assertContext(v);
     if(copy.copy!=='CEDIBLE'||!sameDte(copy,dte))throw new Error('No se confirmó la copia cedible; revisa el TS B28.34.');
     const b=validPdfBytes(copy);
     if(a.length===b.length&&a.every((x,i)=>x===b[i]))throw new Error('La copia cedible coincide con el original.');
     const {PDFDocument}=await libPromise;assertContext(v);
     const [first,second]=await Promise.all([PDFDocument.load(a),PDFDocument.load(b)]);
     if(!first.getPageCount()||!second.getPageCount())throw new Error('Documento sin páginas');
     const pack=await PDFDocument.create();
     for(const src of [first,second])for(const page of await pack.copyPages(src,src.getPageIndices()))pack.addPage(page);
     const bytes=await pack.save();assertContext(v);
     if(v.discarded)return {opened:false,cedible:false};
     const base='DTE_'+dte.document_type+'_'+dte.folio;
     const bundle={original:{url:fileUrl(a),name:base+'_ORIGINAL.pdf'},cedible:{url:fileUrl(b),name:base+'_CEDIBLE.pdf'}};
     const title='Original + copia cedible · '+(Number(dte.document_type)===52?'Guía ':'Factura ')+dte.folio+' · '+dte.environment,name=base+'_PAQUETE_IMPRESION.pdf';
     const url=fileUrl(bytes);v.pdfUrl=url;v.pdfName=name;v.ready=true;v.pdfBytes=bytes;
     v.share=()=>window.SiasDocumentWhatsApp.open(dte.id,v.shareContext);
     let printHtml=null;
     try{printHtml=await consecutivePages(bytes,first.getPageCount());assertContext(v);}catch(error){console.warn('Vista continua PDF no disponible:',error);}
     assertContext(v);
     const autoPrintKey=autoPrintBoth&&printHtml?'pos-both-'+v.id:null;
     const autoPrintAllowed=()=>!v.discarded&&v.company===A.state.me?.companyId&&v.branch===A.state.me?.branchId&&v.token===A.state.token;
     // El PDF oficial combinado sigue descargable; imprime las páginas
     // renderizadas, no el visor PDF embebido ni un segundo diálogo.
     const entry=printHtml?{html:printHtml,kind:'html',title,downloadName:name,share:v.share,bundle:{...bundle,combined:{url,name}},autoPrintKey,autoPrintAllowed}:{url,kind:'pdf',title,downloadName:name,share:v.share,bundle,warning:'No se pudo preparar la vista continua. Usa Imprimir ambas o descarga el paquete PDF.'};
     if(v.directPrint&&autoPrintBoth&&printHtml){
       const printed=await directHtml(v,entry);
       return {opened:printed,cedible:true};
     }
     const opened=window.SiasDocumentViewer.open(entry);
     v.viewerEntry=window.SiasDocumentViewer.current||entry;
     const download=v.host.querySelector('[data-pdf-download]');download.href=url;download.download=name;download.hidden=false;
     const print=v.host.querySelector('[data-pdf-print]');print.hidden=false;print.textContent='Ver ambas copias';
     message(v,'Original y cedible disponibles. Imprime ambas o descarga los archivos oficiales por separado.',!opened);
     // Esperar una sola orden antes de continuar un eventual WhatsApp manual.
     // No volver a llamar print cuando el navegador bloquee el intento.
     if(autoPrintKey&&opened){
       const printed=await window.SiasDocumentViewer.waitAutoPrint(autoPrintKey);
       if(!printed)A.toast('El paquete está preparado. Pulsa Imprimir ambas si no se abrió la impresión.',true);
     }
     return {opened:!!opened,cedible:true};
   }catch(error){
     // La emisión ya se confirmó. No volver a emitir ni declarar fallida la factura.
     const detail=A.errorText(error);const warn='Factura emitida · copia cedible o paquete no disponible. '+(detail?detail+' ':'')+'Revisa el mismo folio; no vuelvas a cobrar ni emitir.';
     try{assertContext(v);if(v.discarded)return {opened:false,cedible:false};
       v.directPrint=false;v.autoPrint=false;v.warning=warn;v.share=()=>window.SiasDocumentWhatsApp.open(dte.id,v.shareContext);
       const opened=original&&sameDte(original,dte)?await showA4(dte,v,false,original):await show(dte,v,'A4');
       A.toast(warn,true);message(v,warn,true);return {opened:!!opened,cedible:false};
     }catch{A.toast(warn,true);message(v,warn,true);return {opened:false,cedible:false};}
   }
 }
 async function openBoth(id){
   const v=view({autoPrint:false,title:'Original + copia cedible'});
   try{
     const original=await A.erpCall('billing.pdf',{id});assertContext(v);
     const d=original.document;
     if(d?.id!==id||!cedibleEligible(d))throw new Error('El documento no tiene una copia cedible confirmable.');
     return await prepareBoth(d,v,true,original);
   }catch(error){discard(v);throw new Error('No se pudo preparar ambas copias. '+A.errorText(error));}
 }
 async function openCedible(id){
  const v=view({autoPrint:false,title:'Copia cedible'});v.cedibleCopy=true;
  try{const ok=await showA4({id},v);if(!ok)throw new Error('Copia cedible no disponible.');return ok;}
  catch(error){discard(v);throw new Error('No se pudo obtener la copia cedible de Facturacion.cl. No se usará el original ni se emitirá otro DTE. '+A.errorText(error));}
 }
 async function recipient(payload){
  try{const r=await A.erpCall('billing.recipient.get',payload);if(r.phone_field_ready!==true)throw new Error('Actualización de documentos tributarios pendiente. Actualiza el backend de SiasCloud.');return r;}
  catch(error){if(/Acción ERP no reconocida|ACCION_NO_EXISTE/.test(error.message||''))throw new Error('Actualización de documentos tributarios pendiente. Actualiza el backend de SiasCloud.');throw error;}
 }
 async function performEmission(payload,format,options={}){const v=options.view||view({...options,autoPrint:options.autoPrint!==false}),progress=progressStart('Validando receptor y preparando DTE…');try{
  // Prefetch de configuración en paralelo para no agregar latencia después de emitir.
  const formatPromise=format?Promise.resolve(format):preferred({document_type:payload.document_type});
  // El POS ya cargó el teléfono en el modal. El backend valida el receptor al emitir.
  const phone=Object.prototype.hasOwnProperty.call(payload,'recipient_phone')?String(payload.recipient_phone??'').trim():(await recipient({document_id:payload.document_id})).phone;assertContext(v);
  progressStep(progress,'Enviando documento tributario…',34);
  const result=await A.erpCall('billing.facturacioncl.issue',{...payload,recipient_phone:phone});
  progressStep(progress,`DTE emitido${result.document?.folio?` · folio ${result.document.folio}`:''}. Preparando impresión…`,74);
  const fmt=String(format||await formatPromise).toUpperCase();
  if(options.includeCedible===true&&options.fromPosCheckout===true&&result.document?.status==='EMITIDO'&&[33,34].includes(Number(result.document.document_type))){
    const paired=await prepareBoth(result.document,v,options.autoPrintBoth===true);result.pdf_opened=paired.opened;result.cedible_prepared=paired.cedible;
  }else result.pdf_opened=await show(result.document,v,fmt);
  progressDone(progress,result.pdf_opened?'Documento listo para abrir / imprimir':'DTE emitido. Opciones de impresión listas');return result;
 }catch(error){progressFail(progress,'La emisión no quedó confirmada');message(v,'La emisión no está confirmada: '+A.errorText(error)+'. Revisa el historial antes de volver a emitir.',true);throw error;}}
 function emit(payload,format,options={}){
  const key=JSON.stringify([A.state.token,A.state.me?.companyId,payload.document_id,payload.document_type,payload.request_key||'MAIN']);
  const running=pendingEmissions.get(key);
  if(running){if(options.view&&options.view!==running.view)discard(options.view);return running.promise;}
  const operation=performEmission(payload,format,options).finally(()=>pendingEmissions.delete(key));
  pendingEmissions.set(key,{promise:operation,view:options.view});return operation;
 }
 window.SiasDtePdf={init:api=>{A=api;},emit,recipient,prepare:view,discard,showHtml,openCedible,openBoth,open:(id,format,options={})=>show({id,status:'EMITIDO'},options.view||view(options),format)};
})();
