/* Lector opcional de cámara, con decodificación local ZXing. */
(()=>{
 'use strict';
 let dialog,run=null,library;
 function loadDecoder(){
  if(window.ZXing?.MultiFormatReader)return Promise.resolve(window.ZXing);
  if(!library)library=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/zxing-0.21.3.min.js';script.onload=()=>window.ZXing?resolve(window.ZXing):reject(new Error('Lector no disponible'));script.onerror=()=>reject(new Error('No se pudo cargar el lector de cámara'));document.head.append(script);}).catch(e=>{library=null;throw e;});
  return library;
 }
 function stopTracks(stream){stream?.getTracks().forEach(t=>t.stop())}
 function active(r){return run===r&&dialog?.open&&r.valid();}
 function stop(){
  const old=run;run=null;
  if(old){clearInterval(old.timer);clearTimeout(old.next);stopTracks(old.stream);old.stream=null;}
  if(dialog){dialog.querySelector('video').srcObject=null;if(dialog.open)dialog.close();}
  if(old?.valid())old.focus?.();
 }
 function ensure(){
  if(dialog)return;
  dialog=document.createElement('dialog');dialog.className='sias-camera-dialog';dialog.setAttribute('aria-labelledby','siasCameraTitle');
  dialog.innerHTML='<header><div><small>PUNTO DE VENTA · SCANNER</small><h2 id="siasCameraTitle">Leer con cámara</h2></div><button type="button" data-cam-close aria-label="Cerrar cámara">×</button></header><section><label>Seleccionar cámara<select data-cam-device aria-label="Seleccionar cámara"><option value="">Automática</option></select></label><div class="sias-cam-preview"><video autoplay playsinline muted aria-label="Vista de cámara"></video><div class="sias-cam-guide" aria-hidden="true"></div></div><div class="sias-cam-feedback"><strong data-cam-status role="status" aria-live="polite">Solicitando acceso a la cámara…</strong><small data-cam-count>0 productos leídos</small></div><button type="button" data-cam-repeat disabled>Repetir último código</button><p>Coloca el código dentro del recuadro. Retira el producto antes de leer el siguiente. Para repetir una unidad, usa el botón de repetición. La imagen no se guarda ni se envía.</p></section><footer><button type="button" data-cam-close>Detener cámara y volver al ticket</button></footer>';
  document.body.append(dialog);
  dialog.querySelectorAll('[data-cam-close]').forEach(b=>b.onclick=stop);
  dialog.addEventListener('cancel',e=>{e.preventDefault();stop()});
  dialog.addEventListener('close',()=>{if(!dialog.open&&run)stop()});
  dialog.querySelector('[data-cam-device]').onchange=()=>{const r=run;if(r&&active(r))startStream(r,dialog.querySelector('[data-cam-device]').value);};
  dialog.querySelector('[data-cam-repeat]').onclick=()=>{const r=run;if(r&&active(r)&&r.lastCode&&!r.busy)processCode(r,r.lastCode,true);};
  window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 }
 function status(s){dialog.querySelector('[data-cam-status]').textContent=s}
 function decodeFrame(z,reader,canvas,video){
  const sw=Math.floor(video.videoWidth*.84),sh=Math.floor(video.videoHeight*.60),w=Math.min(960,sw),h=Math.round(sh*w/sw);
  if(w<2||h<2)return '';
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(video,Math.floor((video.videoWidth-sw)/2),Math.floor((video.videoHeight-sh)/2),sw,sh,0,0,w,h);
  const {data}=ctx.getImageData(0,0,w,h),gray=new Uint8ClampedArray(w*h);
  for(let i=0,j=0;i<data.length;i+=4,j++)gray[j]=(data[i]+2*data[i+1]+data[i+2])>>2;
  try{return reader.decodeWithState(new z.BinaryBitmap(new z.HybridBinarizer(new z.RGBLuminanceSource(gray,w,h)))).getText();}catch(e){return '';}
 }
 async function processCode(r,code,repeat=false){
  if(!active(r)||r.busy||!code)return;
  const now=Date.now();
  if(!repeat&&code===r.lastCode&&!r.removed){r.lastSeen=now;return;}
  r.lastCode=code;r.lastSeen=now;r.removed=false;r.busy=true;
  const repeatBtn=dialog.querySelector('[data-cam-repeat]');repeatBtn.disabled=true;
  try{
   const result=await r.onCode(code,()=>active(r),stop);
   if(!active(r))return;
   if(result?.added){r.count++;dialog.querySelector('[data-cam-count]').textContent=r.count+' lecturas agregadas';}
   status(result?.message||'Código consultado.');
   repeatBtn.disabled=!result?.added;
  }catch(e){if(active(r)){status(e.message||'No se pudo consultar el producto.');repeatBtn.disabled=true;}}
  finally{r.busy=false;}
 }
 async function startStream(r,device=''){
  if(!active(r))return;
  const seq=++r.seq;stopTracks(r.stream);r.stream=null;dialog.querySelector('video').srcObject=null;
  const select=dialog.querySelector('[data-cam-device]');select.disabled=true;
  status('Activando cámara…');
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('Cámara no disponible en este navegador. Usa HTTPS o el lector USB.');
   const z=await loadDecoder();if(!active(r)||seq!==r.seq)return;
   const reader=new z.MultiFormatReader(),hints=new Map();
   hints.set(z.DecodeHintType.POSSIBLE_FORMATS,[z.BarcodeFormat.EAN_13,z.BarcodeFormat.EAN_8,z.BarcodeFormat.UPC_A,z.BarcodeFormat.UPC_E,z.BarcodeFormat.CODE_128,z.BarcodeFormat.CODE_39,z.BarcodeFormat.ITF,z.BarcodeFormat.CODABAR,z.BarcodeFormat.QR_CODE,z.BarcodeFormat.DATA_MATRIX]);
   reader.setHints(hints);
   const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(device?{deviceId:{exact:device}}:{facingMode:{ideal:'environment'}}),width:{ideal:1280},height:{ideal:720}}});
   if(!active(r)||seq!==r.seq){stopTracks(stream);return;}
   r.stream=stream;const video=dialog.querySelector('video');video.srcObject=stream;await video.play();
   if(!active(r)||seq!==r.seq){stopTracks(stream);return;}
   try{const cameras=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');if(active(r)&&seq===r.seq){select.replaceChildren(new Option('Automática',''));cameras.forEach((d,i)=>select.add(new Option(d.label||'Cámara '+(i+1),d.deviceId)));const id=stream.getVideoTracks()[0]?.getSettings()?.deviceId;if(id&&cameras.some(d=>d.deviceId===id))select.value=id;}}catch{}
   if(!active(r)||seq!==r.seq)return;
   status('Cámara activa. Acerca un código.');
   const canvas=document.createElement('canvas');const tick=()=>{
    if(!active(r)||seq!==r.seq)return;
    if(!r.busy&&video.readyState>=2){const code=decodeFrame(z,reader,canvas,video);if(code)processCode(r,code);else if(Date.now()-r.lastSeen>=1500)r.removed=true;}
    r.next=setTimeout(tick,280);
   };tick();
  }catch(e){
   if(!active(r)||seq!==r.seq)return;
   stopTracks(r.stream);r.stream=null;dialog.querySelector('video').srcObject=null;
   status(e.name==='NotAllowedError'?'Permiso de cámara denegado. Habilítalo en el navegador o usa el lector USB.':e.name==='NotFoundError'?'No encontramos una cámara conectada. Usa el lector USB.':e.message||'No se pudo iniciar la cámara.');
  }finally{if(active(r)&&seq===r.seq)select.disabled=false;}
 }
 function open(opts){
  ensure();if(run)stop();const r={...opts,seq:0,stream:null,count:0,lastCode:'',lastSeen:0,removed:true,busy:false};run=r;
  dialog.querySelector('[data-cam-count]').textContent='0 productos leídos';dialog.querySelector('[data-cam-repeat]').disabled=true;dialog.querySelector('[data-cam-device]').replaceChildren(new Option('Automática',''));dialog.showModal();
  r.timer=setInterval(()=>{if(run===r&&!r.valid())stop()},250);
  return startStream(r);
 }
 window.SiasPosCamera={open,stop,decodeFrame};
})();
