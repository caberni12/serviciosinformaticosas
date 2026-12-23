/* PDF local de cotización de planes web. No depende de APIs ni transmite datos. */
var ASWebQuotePDF=(function(){
 "use strict";
 const winAnsi={"€":128,"‘":145,"’":146,"“":147,"”":148,"–":150,"—":151,"…":133,"•":149};
 function literal(value){return '('+Array.from(String(value||'')).map(c=>{
  const code=winAnsi[c]??c.codePointAt(0);
  if(code<32)return ' ';
  if(code>255)return '?';
  if(code===40||code===41||code===92||code>126)return '\\'+code.toString(8).padStart(3,'0');
  return c;
 }).join('')+')';}
 function wrap(value,width){return String(value||'').split(/\r?\n/).flatMap(line=>{let rows=[],current='';for(let word of line.trim().split(/\s+/)){while(word.length>width){if(current){rows.push(current);current='';}rows.push(word.slice(0,width));word=word.slice(width);}if(current&&(current.length+word.length+1>width)){rows.push(current);current='';}current+=(current?' ':'')+word;}rows.push(current);return rows;});}
 function build(data){
  const name=String(data.name||'').trim().slice(0,140),company=String(data.company||'').trim().slice(0,140),plan=data.plan;
  if(!name||!plan||!/^\$[0-9.]+$/.test(plan.price)||!Array.isArray(plan.includes))throw Error('Datos de cotización incompletos');
  const ref=String(data.ref||'AS-WEB').slice(0,70),date=String(data.date||new Date().toLocaleDateString('es-CL'));
  const pages=[];let stream='',y=0;
  function text(x,at,v,size=10,bold=false,color='0.10 0.18 0.27'){stream+=`BT /F${bold?2:1} ${size} Tf ${color} rg 1 0 0 1 ${x} ${at} Tm ${literal(v)} Tj ET\n`;}
  function rect(x,at,w,h,color){stream+=`${color} rg ${x} ${at} ${w} ${h} re f\n`;}
  function footer(){rect(42,37,511,1,'0.82 0.87 0.91');text(42,25,'serviciosinformaticosas.cl  |  Servicios Informáticos AS',8,false,'0.30 0.42 0.53');text(480,25,'Página '+(pages.length+1),8);}
  function newPage(){if(stream){footer();pages.push(stream);}stream='';rect(0,716,595,126,'0.035 0.13 0.23');rect(42,771,45,39,'0.06 0.43 0.70');text(52,784,'AS',21,true,'1 1 1');text(101,798,'SERVICIOS INFORMÁTICOS AS',16,true,'1 1 1');text(101,779,'DESARROLLO WEB | COTIZACIÓN',13,true,'0.56 0.86 1');text(42,741,'Referencia: '+ref,10,false,'1 1 1');text(392,741,'Fecha: '+date,10,false,'1 1 1');y=690;}
  function ensure(h){if(y-h<65)newPage();}
  function heading(v){ensure(28);text(42,y,v,12,true,'0.04 0.37 0.61');y-=19;}
  function lines(v,size=10,bold=false){const limit=Math.floor(505/(size*.56));for(const l of wrap(v,limit)){ensure(size+5);text(42,y,l,size,bold);y-=size+5;}y-=3;}
  newPage();heading('DATOS DEL CLIENTE');lines('Nombre: '+name);if(company)lines('Empresa: '+company);if(data.contact)lines('Contacto: '+String(data.contact).slice(0,254));
  ensure(78);rect(42,y-59,511,69,'0.91 0.96 0.99');text(54,y-9,'PLAN '+String(plan.name).toUpperCase(),13,true,'0.04 0.31 0.52');text(54,y-40,'Valor base: '+plan.price+' CLP',23,true,'0.04 0.29 0.47');text(350,y-38,'Desde / por proyecto',10,true,'0.12 0.36 0.50');y-=79;
  heading('ALCANCE INCLUIDO');for(const item of plan.includes.slice(0,12))lines('• '+String(item),10);
  if(String(data.notes||'').trim()){heading('REQUERIMIENTOS DEL CLIENTE');lines(String(data.notes).trim().slice(0,700));}
  heading('CONDICIONES Y EXCLUSIONES');lines('Valor base oficial publicado para diseño y desarrollo. Alcance final, integraciones especiales, plazos e impuestos aplicables sujetos a confirmación por Servicios Informáticos AS.');
  lines('No incluye dominio, hosting, servidores, almacenamiento, bases de datos en la nube, licencias, APIs de pago ni otros servicios externos.');
  lines('Documento de cotización referencial. No constituye una orden de compra, factura ni aceptación definitiva. La propuesta final se confirma con el equipo AS.',10,true);
  footer();pages.push(stream);
  const objs=[null,'<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  const kids=[];for(const page of pages){const pg=objs.length,st=pg+1;kids.push(pg+' 0 R');objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+st+' 0 R >>');objs.push('<< /Length '+page.length+' >>\nstream\n'+page+'endstream');}
  objs[2]='<< /Type /Pages /Count '+pages.length+' /Kids ['+kids.join(' ')+'] >>';
  let pdf='%PDF-1.4\n',offset=[0];for(let i=1;i<objs.length;i++){offset[i]=pdf.length;pdf+=i+' 0 obj\n'+objs[i]+'\nendobj\n';}
  const xref=pdf.length;pdf+='xref\n0 '+objs.length+'\n0000000000 65535 f \n';for(let i=1;i<objs.length;i++)pdf+=String(offset[i]).padStart(10,'0')+' 00000 n \n';pdf+='trailer\n<< /Size '+objs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return new Uint8Array(Array.from(pdf,c=>c.charCodeAt(0)));
 }
 return {build:build};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=ASWebQuotePDF;
