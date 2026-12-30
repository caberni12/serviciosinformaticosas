/* Aviso sonoro local de escaneo. Solo la captura confirmada solicita un tono. */
(()=>{
 'use strict';
 const key='sias.pos.scan-sound.v1';
 let enabled=true,ctx=null,resuming=null;
 try{enabled=localStorage.getItem(key)!=='off'}catch{}
 function unlock(){
  if(!enabled)return Promise.resolve(false);
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return Promise.resolve(false);
   if(!ctx||ctx.state==='closed')ctx=new Audio();
   if(ctx.state==='running')return Promise.resolve(true);
   if(!resuming)resuming=Promise.resolve(ctx.resume()).then(()=>ctx.state==='running').catch(()=>false).finally(()=>resuming=null);
   return resuming;
  }catch{return Promise.resolve(false);}
 }
 function tone(){
  if(!enabled)return;
  // Never block capture or checkout even if audio is unavailable.
  unlock().then(ok=>{
   if(!ok||!enabled)return;
   try{
    const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type='sine';osc.frequency.setValueAtTime(1580,now);osc.frequency.setValueAtTime(1420,now+.065);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.18,now+.006);gain.gain.exponentialRampToValueAtTime(.0001,now+.092);
    osc.connect(gain);gain.connect(ctx.destination);osc.onended=()=>{osc.disconnect();gain.disconnect()};osc.start(now);osc.stop(now+.1);
   }catch{}
  }).catch(()=>{});
 }
 function bind(button){
  if(!button)return;
  const draw=()=>{button.setAttribute('aria-pressed',String(enabled));button.setAttribute('aria-label',enabled?'Desactivar sonido de escaneo':'Activar sonido de escaneo');button.title=enabled?'Sonido de escaneo activado':'Sonido de escaneo silenciado';};
  draw();button.addEventListener('click',()=>{enabled=!enabled;try{localStorage.setItem(key,enabled?'on':'off')}catch{}draw();if(enabled)unlock()});
 }
 window.SiasPosSound={unlock,tone,bind,get enabled(){return enabled}};
})();
