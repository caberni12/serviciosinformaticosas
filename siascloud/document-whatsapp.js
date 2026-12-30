/* SiasCloud · entrega manual del PDF oficial. No emite, no sube, no envía automáticamente. */
(()=>{
 'use strict';
 const types={33:'Factura electrónica',34:'Factura exenta',39:'Boleta electrónica',41:'Boleta exenta',52:'Guía de despacho',56:'Nota de débito',61:'Nota de crédito'};
 let A,dlg,active=null,generation=0;
 function normalizePhone(value){
  const raw=String(value||'').trim();
  if(!/^(?:\+|00)?[\d\s().-]+$/.test(raw))return '';
  let n=raw.replace(/\D/g,'');if(raw.startsWith('00'))n=n.slice(2);
  if(!raw.startsWith('+')&&!raw.startsWith('00')){if(n.length===9)n='56'+n;else if(!/^56\d{9}$/.test(n))return '';}
  return /^[1-9]\d{7,14}$/.test(n)?n:'';
 }
 function context(){return JSON.stringify([A.state.token,A.state.me?.companyId,A.state.me?.branchId,A.state.branchScope]);}
 function valid(run){return active===run&&run.context===context()&&!!A.state.token&&dlg?.open;}
 function close(){generation++;if(active?.url)URL.revokeObjectURL(active.url);active=null;if(dlg?.open)dlg.close();}
 function ensure(){
  if(dlg)return;
  dlg=document.createElement('dialog');dlg.className='sias-wa-dialog';dlg.setAttribute('aria-labelledby','siasWaTitle');
  dlg.innerHTML='<header><div><small>ENTREGA DE DOCUMENTOS</small><h2 id="siasWaTitle">Enviar por WhatsApp</h2></div><button type="button" data-wa-close aria-label="Cerrar">×</button></header><section><div class="sias-wa-document" data-wa-document role="status">Consultando PDF oficial…</div><div data-wa-fields hidden><label for="siasWaPhone">Número de WhatsApp del destinatario</label><input id="siasWaPhone" type="tel" autocomplete="off" placeholder="+56 9 1234 5678" maxlength="30"><small>Verifica que corresponda al receptor. Puedes cambiarlo para este envío.</small><p class="sias-wa-instructions">1. Guarda el PDF oficial.<br>2. Abre WhatsApp y adjunta ese archivo con el clip.<br>3. Revisa el destinatario y pulsa Enviar.</p><div class="sias-wa-actions"><a data-wa-download download>Guardar PDF</a><a data-wa-chat target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a><button type="button" data-wa-native hidden>Compartir PDF…</button></div><small data-wa-native-note hidden>Si tu dispositivo admite compartir archivos, elige WhatsApp y selecciona el chat correcto.</small></div><p class="sias-wa-status" data-wa-status role="status" aria-live="polite"></p><button type="button" data-wa-retry hidden>Consultar PDF nuevamente</button></section><footer>Solo se prepara el envío. SiasCloud no vuelve a emitir ni confirma la entrega por WhatsApp.</footer>';
  document.body.append(dlg);
  const q=s=>dlg.querySelector(s);
  q('[data-wa-close]').onclick=close;dlg.addEventListener('cancel',e=>{e.preventDefault();close()});dlg.addEventListener('close',()=>{if(!dlg.open&&active)close()});
  q('#siasWaPhone').oninput=updateLink;
  q('[data-wa-chat]').onclick=e=>{if(!active||!valid(active)||!normalizePhone(q('#siasWaPhone').value)||!active.url){e.preventDefault();q('[data-wa-status]').textContent='Verifica el número y carga el PDF antes de continuar.';return;}q('[data-wa-status]').textContent='Abriendo WhatsApp. Adjunta el PDF guardado y pulsa Enviar en el chat.';};
  q('[data-wa-download]').onclick=e=>{if(!active||!valid(active)||!active.url){e.preventDefault();return;}q('[data-wa-status]').textContent='Descarga solicitada. Abre WhatsApp y selecciona el archivo PDF.';};
  q('[data-wa-native]').onclick=async()=>{const run=active;if(!run||!valid(run)||!run.file)return;try{await navigator.share({files:[run.file],title:run.title,text:run.message});if(valid(run))q('[data-wa-status]').textContent='Archivo compartido con la aplicación elegida. Comprueba el envío en WhatsApp.';}catch(e){if(valid(run))q('[data-wa-status]').textContent=e.name==='AbortError'?'Envío cancelado.':'No se pudo compartir directamente. Guarda el PDF y adjúntalo en WhatsApp.';}};
  setInterval(()=>{if(active&&!valid(active))close()},500);
 }
 function updateLink(){
  const a=dlg.querySelector('[data-wa-chat]'),n=normalizePhone(dlg.querySelector('#siasWaPhone').value);
  if(active?.url&&n&&valid(active)){a.href='https://wa.me/'+n+'?text='+encodeURIComponent(active.message);a.removeAttribute('aria-disabled');}
  else{a.removeAttribute('href');a.setAttribute('aria-disabled','true');}
 }
 function parsePDF(base64){
  const data=String(base64||'').replace(/^data:application\/pdf;base64,/i,'').replace(/\s/g,'');
  if(data.length>41943040)throw new Error('El PDF supera el tamaño permitido.');
  const raw=atob(data);if(!raw.startsWith('%PDF-'))throw new Error('El proveedor todavía no devuelve un PDF válido.');
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
 }
 async function open(id,expectedContext=null){
  if(!A?.state.token||!id||(expectedContext&&expectedContext!==context())){A?.toast('Abre el documento desde tu sesión activa.',true);return false;}
  ensure();close();const run={id,context:context(),serial:++generation};active=run;dlg.showModal();
  const q=s=>dlg.querySelector(s);
  q('[data-wa-fields]').hidden=true;q('[data-wa-retry]').hidden=true;q('[data-wa-native]').hidden=true;q('[data-wa-native-note]').hidden=true;q('[data-wa-status]').textContent='';q('[data-wa-document]').textContent='Consultando PDF oficial…';q('#siasWaPhone').value='';q('[data-wa-download]').removeAttribute('href');updateLink();
  try{
   const r=await A.erpCall('billing.pdf',{id});if(!valid(run))return false;
   const d=r.document;
   if(!d||d.id!==id||d.status!=='EMITIDO'||!d.folio||!types[Number(d.document_type)])throw new Error('El documento tributario no tiene una emisión confirmada.');
   const bytes=parsePDF(r.pdf_base64);
   const demo=String(d.environment||'').toUpperCase()!=='PRODUCCION';
   run.title=types[Number(d.document_type)]+' · Folio '+d.folio;
   run.message=(demo?'Documento de prueba, sin validez tributaria. ':'Hola, adjuntamos su ')+ (demo?run.title:run.title)+'. Gracias.';
   const filename=(demo?'PRUEBA_':'')+'DTE_'+Number(d.document_type)+'_'+String(d.folio).replace(/[^\dA-Za-z_-]/g,'')+'.pdf';
   run.file=new File([bytes],filename,{type:'application/pdf'});run.url=URL.createObjectURL(run.file);
   q('[data-wa-document]').textContent=run.title+(demo?' · AMBIENTE DE PRUEBA / NO PRODUCCIÓN':' · PDF oficial');
   q('#siasWaPhone').value=String(d.recipient_phone||'').slice(0,30);
   const dl=q('[data-wa-download]');dl.href=run.url;dl.download=filename;
   q('[data-wa-fields]').hidden=false;
   let native=false;try{native=!!navigator.share&&!!navigator.canShare?.({files:[run.file]});}catch{}
   q('[data-wa-native]').hidden=!native;q('[data-wa-native-note]').hidden=!native;
   updateLink();return true;
  }catch(e){if(valid(run)){q('[data-wa-document]').textContent='PDF no disponible';q('[data-wa-status]').textContent='No se pudo recuperar el PDF oficial. '+A.errorText(e)+'. Consulta el mismo folio; no vuelvas a emitir.';const retry=q('[data-wa-retry]');retry.hidden=false;retry.onclick=()=>open(id,run.context);}return false;}
 }
 window.SiasDocumentWhatsApp={init:api=>{A=api;},open,context,normalizePhone};
})();
