/* Visual guide only. No issuance or printing on preview. */
(()=>{"use strict";
const formats=Object.freeze({A4:{label:"A4",size:"210 × 297 mm",description:"Hoja de tamaño fijo",cls:"a4"},"80MM":{label:"80 mm",size:"80 mm de ancho",description:"Rollo térmico · largo variable",cls:"p80"},"58MM":{label:"57/58 mm",size:"57–58 mm de ancho",description:"Rollo térmico compacto · largo variable",cls:"p58"}});
function normalized(value,fallback="80MM"){return Object.hasOwn(formats,value)?value:Object.hasOwn(formats,fallback)?fallback:"80MM";}
function options(value){const selected=normalized(value);return Object.entries(formats).map(([key,v])=>'<option value="'+key+'" '+(selected===key?'selected':'')+'>'+v.label+' · '+v.size+'</option>').join('');}
function preview(value){const p=formats[normalized(value)];return '<div class="paper-preview-component"><div class="paper-preview-info"><strong>'+p.label+'</strong><span>'+p.size+'</span><small>'+p.description+'</small></div><div class="paper-preview-stage"><div class="paper-preview-sheet '+p.cls+'" role="img" aria-label="Ejemplo de papel '+p.label+'"><div class="paper-example-head"><b>SiasCloud ERP</b><small>DOCUMENTO DE EJEMPLO</small></div><div class="paper-example-line"></div><div class="paper-example-item"><span>Artículo ejemplo</span><b>$1.000</b></div><div class="paper-example-item"><span>Artículo ejemplo</span><b>$2.000</b></div><div class="paper-example-total"><span>Total</span><strong>$3.000</strong></div><small class="paper-example-foot">VISTA ILUSTRATIVA · SIN VALIDEZ TRIBUTARIA</small></div></div><small class="paper-preview-note">Proporciones ilustrativas. La impresora debe admitir el tamaño seleccionado.</small></div>'}
// Preferencia del equipo, aislada por empresa, sucursal y usuario; nunca modifica el servidor.
function directKey(me){return me?.companyId&&me?.user?.id?'sias.printout.v1:'+JSON.stringify([me.companyId,me.branchId||'',me.user.id]):null;}
function directEnabled(me){try{const k=directKey(me);return !!k&&localStorage.getItem(k)==='1';}catch{return false;}}
function directControl(me){return '<label class="toggle-card sias-printout-setting"><input type="checkbox" data-sias-printout '+(directEnabled(me)?'checked':'')+'><span><strong>Impresión directa (Print Out)</strong><small>Al cobrar o emitir, omite la vista previa del ERP y solicita una sola impresión del documento preparado. El navegador o Windows puede pedir confirmar la impresora. Se guarda en este equipo, usuario y sucursal.</small></span></label>'; }
function bindDirect(root,me,onChange){
 const checkbox=root?.querySelector('[data-sias-printout]'),key=directKey(me);if(!checkbox||!key)return;
 checkbox.addEventListener('change',()=>{try{localStorage.setItem(key,checkbox.checked?'1':'0');if(localStorage.getItem(key)!==(checkbox.checked?'1':'0'))throw Error();onChange?.(checkbox.checked,false);}catch{checkbox.checked=directEnabled(me);onChange?.(checkbox.checked,true);}});
}
window.SiasPaperUI=Object.freeze({formats,normalized,options,preview,directEnabled,directControl,bindDirect});
})();
