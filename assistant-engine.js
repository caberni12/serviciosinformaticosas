/* Motor compartido de AS Virtual. Responde localmente; el envío es opcional y se gestiona en la interfaz. */
var ASAssistant = (function () {
  "use strict";
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  var topics = [
    {key:"tienda", re:/\b(tienda|ecommerce|e commerce|carrito|vender online|venta online)\b/, text:"Para vender online podemos preparar catálogo, carrito y gestión de pedidos. El pago en línea depende de la integración que necesites.", question:"¿Qué productos venderás y cuántos tienes aproximadamente?", chips:["Tengo menos de 50 productos","Necesito integrar pagos","Solicitar propuesta"]},
    {key:"gestion", re:/\b(gestion|sistema|sistemas|software|programa|programas|inventario|stock|flota|erp|crm|conductores|vehiculos|kpi|sistema administrativo)\b/, text:"Podemos reunir tus procesos en un sistema con usuarios, permisos y reportes. Conviene comenzar por el proceso que hoy te quita más tiempo.", question:"¿Quieres controlar inventario, clientes, flota u otro proceso?", chips:["Controlar inventario","Gestionar una flota","Gestionar clientes"]},
    {key:"movil", re:/\b(android|movil|moviles|apk|app|apps|aplicacion|aplicaciones|iphone|ios)\b/, text:"Desarrollamos aplicaciones Android y web. Podemos incorporar cámara, QR, GPS o conexión con tu sistema según el alcance.", question:"¿Qué tarea principal hará la aplicación?", chips:["Trabajar en terreno","Leer códigos QR","Conectar con mi sistema"]},
    {key:"integracion", re:/\b(api|apis|integracion|integrar|automatizar|automatizacion|facturacion|facturacion cl)\b/, text:"Podemos conectar sistemas por API y automatizar el intercambio de información. Antes hay que revisar la documentación y los accesos disponibles.", question:"¿Qué dos sistemas necesitas conectar y qué datos deben intercambiar?", chips:["Integrar facturación","Conectar con mi web","Solicitar propuesta"]},
    {key:"datos", re:/\b(postgresql|postgres|supabase|sql|base de datos|bases de datos|migracion|migrar)\b/, text:"Trabajamos con PostgreSQL, Supabase y migraciones. Podemos revisar estructura, consultas, permisos y conexión con aplicaciones.", question:"¿Buscas crear una base de datos, migrarla o resolver un problema?", chips:["Crear base de datos","Migrar mis datos","Resolver un error"]},
    {key:"soporte", re:/\b(soporte|error|falla|funciona|arreglar|reparar|mantencion|mantenimiento|lento|lenta|optimizar)\b/, text:"Podemos revisar el problema y definir la corrección. Para orientarte necesito el mensaje de error o el paso en que falla.", question:"¿En qué programa o sitio ocurre y qué aparece en pantalla?", chips:["Error en mi sitio web","Problema con una aplicación","Hablar con una persona"]},
    {key:"web", re:/\b(web|webs|pagina|paginas|sitio|sitios|landing|corporativa|corporativo|portal)\b/, text:"Podemos crear una web adaptable a celular, con tus servicios, proyectos y un formulario de contacto. También podemos mejorar una web que ya tengas.", question:"¿La necesitas para presentar tu negocio o para vender online?", chips:["Presentar mi negocio","Vender online","Mejorar mi web actual"]}
  ];
  function findTopic(s) { if(/\b(error|falla|no funciona|problema tecnico)\b/.test(s))return topics.find(function(t){return t.key==="soporte";}); if(/\b(integrar|integracion|conectar|api|apis|facturacion)\b/.test(s))return topics.find(function(t){return t.key==="integracion";}); return topics.find(function(t){return t.re.test(s);}); }
  function clp(n) { return "$" + Math.round(Number(n)).toLocaleString("es-CL"); }
  function reply(input) {
    input=input||{};
    var raw=String(input.message||"").trim().slice(0,2000), s=norm(raw), cfg=input.config||{};
    var history=Array.isArray(input.history)?input.history.slice(-12):[];
    var previous=history.filter(function(m){return m.role==="assistant"&&m.topic;}).pop();
    // Accept natural greetings, including a greeting followed by a request.
    // Keep the rest of the message for intent matching; do not discard the request.
    var greeting=/^(hola+|holi|buenas tardes|buenas noches|buenos dias|buen dia|buenas|hey|saludos)(?: (?:dot|as virtual|asistente|bot|equipo|amigo|amiga))?(?: (?:que tal|como estas|como estan|como va))?(?: |$)/;
    var greetingMatch=s.match(greeting);
    var greeted=!!greetingMatch;
    if(greeted) s=s.slice(greetingMatch[0].length).trim();
    var topic=findTopic(s), key=topic?topic.key:(previous?previous.topic:"");
    var context=topics.find(function(t){return t.key===key;});
    var projects=(input.projects||[]).filter(function(p){return String(p.publicado||"SI").toUpperCase()==="SI"&&String(p.activo||"SI").toUpperCase()!=="NO";});
    var products=(input.products||[]).filter(function(p){return String(p.activo||"SI").toUpperCase()!=="NO";});
    var industries={ropa:/\b(ropa|moda|vestuario|vestidos|zapatos|calzado|boutique|textil)\b/,gastronomia:/\b(restaurante|restaurantes|comida|cafeteria|pasteleria|reposteria|gastronomia|panaderia|menu|pizza|sushi)\b/,logistica:/\b(logistica|transporte|camiones|despacho|distribucion|flota|delivery)\b/,belleza:/\b(peluqueria|barberia|belleza|estetica|salon|spa|unas)\b/,construccion:/\b(construccion|constructora|remodelacion|electricista|gasfiteria|arquitectura)\b/,servicios:/\b(consultoria|asesoria|servicios|profesional|empresa|negocio)\b/};
    var matchedIndustry=Object.keys(industries).find(function(k){return industries[k].test(s);});
    var industry=matchedIndustry && matchedIndustry!=="servicios"?matchedIndustry:previous&&previous.industry||matchedIndustry||"servicios";
    if(!Object.prototype.hasOwnProperty.call(industries,industry))industry="servicios";
    var stage="", planRoute="";
    function out(text,chips,links) { return {text:(greeted&&s?"¡Hola! ":"")+text,suggestions:(chips||[]).slice(0,3),links:links||[],topic:key,industry:industry,stage:stage,planRoute:planRoute}; }
    function withPreview(answer,route){
      var type=String(route||"web-profesional").replace(/^web-/,"");
      if(/^(emprendedor|profesional|catalogo|tienda|empresarial)$/.test(type)){
        answer.preview={type:type,industry:industry};
        answer.links=(answer.links||[]).concat([{label:"Abrir prototipo interactivo",url:"https://serviciosinformaticosas.cl/prototipo-web.html?tipo="+type+"&rubro="+industry}]);
      }
      return answer;
    }
    if (!s&&greeted) {
      var greetingText=/como estas|como estan|que tal|como va/.test(norm(raw))?"¡Hola! Muy bien, gracias.":"¡Hola! Qué gusto saludarte.";
      return out(greetingText+" Soy "+(cfg.assistant_name||"AS Virtual")+", el asistente de Servicios Informáticos AS. ¿En qué puedo ayudarte hoy?",["Crear una página web","Mejorar un sistema","Ver precios web"]);
    }
    if (!s) return out("Cuéntame qué necesitas y te ayudo a definir el siguiente paso.",["Crear una página web","Necesito soporte","Ver proyectos"]);
    if (/^(como estas|como estan|que tal|como va|todo bien)$/.test(s))
      return out("¡Todo bien, gracias! Estoy disponible para orientarte sobre nuestros servicios. ¿Qué necesitas?",["Crear una página web","Mejorar un sistema","Ver precios web"]);
    if (/^(quien eres|quien sos|como te llamas|eres (?:un )?(?:bot|robot|ia|inteligencia artificial|humano|humana)|estoy hablando con (?:un bot|una ia|una persona))$/.test(s))
      return out("Soy "+(cfg.assistant_name||"AS Virtual")+", el asistente automatizado de Servicios Informáticos AS. Puedo orientarte, consultar los planes publicados y ayudarte a preparar una solicitud. Si necesitas a una persona, puedes dejar tu consulta cuando prefieras.",["Ver servicios","Ver precios web","Hablar con una persona"]);
    if (/^(?:que (?:hacen|haces|ofrecen|ofreces|servicios (?:tienen|ofrecen|prestan)|puedes hacer)|ver servicios|servicios|en que (?:me puedes|me pueden|puedes) ayudar)$/.test(s))
      return out("Te podemos ayudar con desarrollo de páginas web y tiendas online, aplicaciones Android, sistemas administrativos, integraciones, bases de datos y soporte. ¿Qué proyecto tienes en mente?",["Crear una página web","Mejorar un sistema","Necesito soporte"]);
    if (/^(adios|chao|chau|hasta luego|hasta pronto|nos vemos|que tengas buen dia)$/.test(s))
      return out("¡Hasta pronto! Gracias por visitar Servicios Informáticos AS. Aquí estaré si necesitas orientación.",[]);

    // The tariff is read directly from the same cards displayed on the website.
    var webPlans=Array.isArray(input.webPlans)?input.webPlans:[];
    var showPlan=function(route){return webPlans.find(function(p){return p.route===route;});};
    var noInfra="Valores desde, CLP por proyecto. Solo diseño y desarrollo; dominio, hosting, servidores, almacenamiento, licencias y otros servicios externos se cotizan aparte. Alcance e impuestos por confirmar.";
    var explicitWeb=/\b(web|webs|pagina|paginas|sitio|sitios|landing|ecommerce|e commerce|tienda online|catalogo digital|plan emprendedor|plan profesional|plan empresarial)\b/.test(s);
    var priceAsk=/\b(cotiz\w*|presupuesto|precio\w*|valor\w*|costo\w*|costar|cuesta\w*|cobran|cobras|tarifa\w*|tarifario|planes|cuanto (?:sale|salen|vale|valen|es|seria|pago))\b/.test(s)&&!/\b(tiempo|tarda|demora|plazo)\b/.test(s);
    var webIntent=explicitWeb||priceAsk&&/^(web|tienda)$/.test(key);
    var previewAsk=/\b(prototipo\w*|maqueta\w*|muestras?|modelos?|plantillas?|diseno de ejemplo|vista previa|como (?:se veria|quedaria|seria)|demo|demostracion|ejemplos?)\b/.test(s);
    var improveAsk=/\b(mejor\w*|moderniz\w*|redisen\w*|actualiz\w*|renov\w*|optimiz\w*|perfeccion\w*|agregar funcionalidades|nuevas funciones)\b/.test(s)&&!/\b(mejor plan|mejor precio|cual es mejor|cual me recomiendas)\b/.test(s);
    var route="";
    if(/\b(plan )?emprendedor\b/.test(s)&&webIntent || s==="emprendedor")route="web-emprendedor";
    else if(/\b(plan )?empresarial\b/.test(s)&&webIntent || s==="empresarial")route="web-empresarial";
    else if(/\b(tienda online|tienda virtual|ecommerce|e commerce|carrito|vender online|venta online|vender en internet|pagos en linea)\b/.test(s))route="web-tienda";
    else if(/\b(catalogo digital|catalogo web|catalogo de productos|catalogo con whatsapp|catalogo por whatsapp)\b/.test(s)||s==="catalogo")route="web-catalogo";
    else if(/\b(plan profesional|web profesional|pagina profesional|pagina corporativa|web corporativa|sitio corporativo|varias secciones)\b/.test(s)||s==="profesional")route="web-profesional";
    else if(/\b(landing page|pagina informativa|pagina sencilla|pagina basica|web basica|pagina simple)\b/.test(s))route="web-emprendedor";
    var priorPlan=previous&&showPlan(previous.planRoute);
    function planAnswer(p,preview){
      key=p.route==="web-tienda"?"tienda":"web";planRoute=p.route;stage="plan";
      var answer=out("Cotización preliminar · Plan "+p.name+"\nDesde "+p.price+" CLP por proyecto.\nIncluye: "+p.includes.join("; ")+".\n"+noInfra+"\n¿Quieres ver cómo podría quedar o solicitar una propuesta?",["Ver prototipo","Solicitar propuesta","Ver precios web"],[{label:"Cotizar "+p.name,action:p.route},{label:"Dejar mis datos",action:"contact"}]);
      return preview?withPreview(answer,p.route):answer;
    }
    function tariffs(){
      key="web";stage="tarifas";
      if(!webPlans.length)return out("No pude cargar el tarifario oficial en este momento. Puedes consultar la sección Precios o dejar tu consulta; no voy a inventar valores.",["Ver prototipo"],[{label:"Consultar precios publicados",action:"prices"},{label:"Contactar",action:"contact"}]);
      var labels={"web-emprendedor":"página informativa","web-profesional":"sitio corporativo","web-catalogo":"productos y pedidos por WhatsApp","web-tienda":"carrito y pedidos online","web-empresarial":"sistemas a medida"};
      return out("Estos son los precios publicados de desarrollo web:\n"+webPlans.map(function(p){return "• "+p.name+": desde "+p.price+" CLP · "+(labels[p.route]||"");}).join("\n")+"\n"+noInfra+"\n¿Cuál se ajusta mejor a tu negocio?",["Ver prototipo","Emprendedor","Profesional"],webPlans.map(function(p){return {label:"Cotizar "+p.name,action:p.route};}));
    }
    // Maintenance and improvements are not the same as a new development plan.
    if(/\b(mantencion|mantenimiento|soporte mensual|soporte anual)\b/.test(s)&&priceAsk){
      var support=Array.isArray(input.supportPlans)?input.supportPlans:[];
      return out((support.length?"Estos son los valores publicados de mantención opcional:\n"+support.map(function(p){return p.name+": "+p.price;}).join("\n"):"La mantención se cotiza según el tipo de soporte.")+"\nNo incluye infraestructura ni nuevas funcionalidades. ¿Qué sistema o web necesitas mantener?",["Mejorar mi página web","Mejorar un sistema","Solicitar propuesta"],[{label:"Consultar mantención",action:"request"}]);
    }
    if(improveAsk){
      stage="mejora";
      if(/\b(inventario|stock|bodega)\b/.test(s)&&!explicitWeb){
        key="gestion";return out("Para mejorar el inventario, revisaría entradas y salidas, stock por ubicación, alertas de mínimos, lectura de códigos de barras y reportes de diferencias. Podemos conectar la base de datos actual si es compatible. ¿Hoy llevas el inventario en Excel, en un ERP o en otro sistema?",["Control en Excel","Tengo un sistema propio","Necesito escáner"],[{label:"Solicitar diagnóstico",action:"contact"}]);
      }
      if(/\b(clientes|crm)\b/.test(s)&&!explicitWeb){
        key="gestion";return out("Para gestionar mejor tus clientes podemos centralizar fichas, historial de ventas y solicitudes, seguimientos y permisos. ¿Qué información registras actualmente y qué proceso quieres automatizar?",["Seguimiento de clientes","Historial de ventas","Solicitar propuesta"],[{label:"Solicitar diagnóstico",action:"contact"}]);
      }
      if(/\b(reportes|informes|indicadores|kpi)\b/.test(s)&&!explicitWeb){
        key="gestion";return out("Podemos incorporar reportes por fechas, usuarios, ventas, inventario o clientes, exportación a Excel/PDF y un panel de indicadores. ¿Desde qué base de datos o programa debemos obtener la información?",["Base de datos","Excel","Solicitar propuesta"]);
      }
      if(explicitWeb||key==="web"||key==="tienda"){
        key="web";
        var extra=/\b(lent[oa]|velocidad|carga|rendimiento)\b/.test(s)?"Podemos medir velocidad y revisar imágenes, scripts y alojamiento.":/\b(diseno|visual|antigua|antiguo|moderna|moderno|apariencia)\b/.test(s)?"Podemos renovar el diseño, navegación, tipografía y experiencia móvil sin perder contenido.":"Podemos mejorar diseño y navegación, velocidad de carga, adaptación a celulares, SEO, formularios y catálogo.";
        return withPreview(out(extra+"\nPrimero necesito saber qué web tienes y qué objetivo buscas: conseguir más consultas, vender más o corregir errores. "+(priceAsk?"Un rediseño a medida se cotiza tras revisar la web; los precios de páginas nuevas están publicados. ":"")+"¿Qué te gustaría corregir primero?",["Mejorar diseño","Mejorar velocidad","Agregar ventas online"],[{label:"Solicitar revisión de mi web",action:"contact"},{label:"Ver precios de páginas nuevas",action:"prices"}]),route||"web-profesional");
      }
      if(key==="gestion"||/\b(sistema|inventario|software|programa|erp|crm)\b/.test(s)){
        key="gestion";
        return out("Sí. Podemos mejorar tu sistema sin empezar necesariamente desde cero: revisar su base de datos, tiempos de respuesta, inventario, gestión de clientes, seguridad, usuarios y reportes. "+(priceAsk?"El costo depende del código existente y módulos; no se puede fijar sin revisar el alcance. ":"")+"¿Qué problema tienes hoy? ¿Necesitas corregir errores, agregar módulos o integrar otros sistemas?",["Mejorar inventario","Gestionar clientes","Agregar reportes"],[{label:"Solicitar diagnóstico",action:"contact"}]);
      }
      if(key==="movil"){
        return out("Podemos mejorar tu aplicación: corregir errores, renovar pantallas, acelerar la carga, incorporar notificaciones, cámara, QR o nuevas funciones según el código disponible. ¿Funciona en Android, iOS o escritorio y qué quieres cambiar?",["Corregir errores","Mejorar la interfaz","Agregar funciones"]);
      }
      return out("Claro. Podemos mejorar un proyecto existente sin reemplazarlo necesariamente. Para orientarte, ¿se trata de una página web, una aplicación o un sistema de gestión?",["Mejorar mi página web","Mejorar una aplicación","Mejorar un sistema"]);
    }
    if(previous&&previous.stage==="mejora"&&/^(?:diseno|diseno visual|velocidad|carga|seo|inventario|reportes|clientes|agregar ventas online|agregar funciones|corregir errores)$/.test(s)){
      stage="mejora";
      return out("Podemos revisar ese punto y priorizarlo según el impacto. ¿Qué tienes actualmente y qué resultado esperas conseguir? Si ya tienes una web, comparte su dirección en la solicitud; si es un sistema, describe el módulo y el problema.",["Solicitar propuesta","Dejar mis datos"],[{label:"Solicitar revisión",action:"contact"}]);
    }
    if(previewAsk&&(explicitWeb||route||key==="web"||key==="tienda"||/\b(prototipo\w*|maqueta\w*|plantillas?|vista previa)\b/.test(s))){
      var demoRoute=route||(priorPlan&&priorPlan.route)||(key==="tienda"?"web-tienda":key==="gestion"?"web-empresarial":"web-profesional");
      if(matchedIndustry==="ropa"&&!route&&!priorPlan)demoRoute="web-catalogo";
      var demo=showPlan(demoRoute);key=demoRoute==="web-tienda"?"tienda":"web";stage="prototipo";planRoute=demoRoute;
      return withPreview(out("Te muestro una demostración navegable de "+(demo?demo.name.toLowerCase():"página web")+" adaptada a un rubro de ejemplo. Puedes abrirla, cambiar de estilo y explorar el diseño. Es un prototipo ilustrativo, no un sitio definitivo. "+(demo?"El plan publicado parte desde "+demo.price+" CLP. ":"")+(matchedIndustry&&matchedIndustry!=="servicios"?"¿Te gustaría adaptar este estilo a tu negocio?":"¿Qué tipo de negocio tienes?"),["Prototipo tienda online","Prototipo catálogo digital","Ver precios web"],demo?[{label:"Cotizar "+demo.name,action:demo.route}]:[]),demoRoute);
    }
    var plan=showPlan(route);
    if(plan)return planAnswer(plan,true);
    if(priorPlan&&priceAsk&&!explicitWeb&&!topic)return planAnswer(priorPlan,true);
    if(previous&&previous.stage==="mejora"&&priceAsk&&!explicitWeb){
      stage="mejora";
      return out("La mejora de un proyecto existente requiere revisar su estado, el código y las funciones solicitadas. No hay un precio fijo para esa intervención. Podemos preparar una propuesta según la revisión. ¿Qué necesitas cambiar exactamente?",["Solicitar diagnóstico","Dejar mis datos"],[{label:"Solicitar revisión",action:"contact"}]);
    }
    if(key==="gestion"&&priceAsk&&!explicitWeb){
      var business=showPlan("web-empresarial");stage="sistema";
      return out("Un sistema personalizado se cotiza según módulos, usuarios, base de datos e integraciones. "+(business?"El plan Empresarial publicado parte desde "+business.price+" CLP para desarrollo a medida; no es un precio final para tu requerimiento. ":"")+"¿Qué funciones necesitas: inventario, clientes, ventas o reportes?",["Controlar inventario","Gestionar clientes","Agregar reportes"],[{label:"Solicitar propuesta a medida",action:"contact"}]);
    }
    if(explicitWeb&&priceAsk&&/\b(vender|venta|productos|ropa|catalogo|comercio)\b/.test(s)&&!route){
      key="web";stage="tarifas";var c=showPlan("web-catalogo"),t=showPlan("web-tienda");
      if(c&&t)return withPreview(out("Para vender productos hay dos opciones: Catálogo digital desde "+c.price+" CLP (consultas y pedidos por WhatsApp) o Tienda online desde "+t.price+" CLP (carrito y gestión de pedidos). "+noInfra+" ¿Cómo prefieres recibir los pedidos?",["Catálogo digital","Tienda online","Ver precios web"],[{label:"Cotizar catálogo",action:c.route},{label:"Cotizar tienda",action:t.route}]),"web-catalogo");
    }
    if(webIntent&&priceAsk || !key&&/^(?:precios?|tarifas?|tarifario|planes|cuanto (?:cuesta|sale|vale)|que precios tienen|cuales son los precios|cuanto cobran|cuanto cobras)$/.test(s))return tariffs();
    if(/\b(dominio|hosting|alojamiento|servidor|servidores|infraestructura)\b/.test(s)&&(explicitWeb||key==="web"||key==="tienda"||priorPlan)){
      return out("El precio de desarrollo no incluye dominio, hosting, servidores, servicios externos ni licencias. Podemos orientarte sobre qué infraestructura necesitas y cotizar esos costos por separado. ¿Ya tienes dominio y hosting?",["Tengo dominio y hosting","Necesito cotizar hosting","Ver precios web"],[{label:"Consultar infraestructura",action:"contact"}]);
    }
    if(priorPlan&&/\b(que incluye|que trae|que contiene|caracteristicas|que tiene|que ofrece)\b/.test(s))return planAnswer(priorPlan,true);
    if(explicitWeb&&(/\b(quiero|necesito|busco|crear|hacer|desarrollar|requiero|quisiera|pagina|sitio|web)\b/.test(s))&&key!=="soporte"&&key!=="integracion"){
      key="web";stage="tipo-web";
      if(matchedIndustry==="ropa"||/\b(vender|productos|catalogo|venta|comercio)\b/.test(s)){
        var c=showPlan("web-catalogo"),t=showPlan("web-tienda");
        return withPreview(out("Para vender productos, puedes elegir un catálogo con consultas y pedidos por WhatsApp"+(c?" desde "+c.price+" CLP":"")+" o tienda con carrito y pedidos online"+(t?" desde "+t.price+" CLP":"")+". ¿Cómo prefieres recibir los pedidos?",["Catálogo digital","Tienda online","Ver precios web"]), "web-catalogo");
      }
      return withPreview(out("Podemos crear una página moderna, adaptable a celulares y diseñada para tu negocio. Puedes ver una propuesta visual de ejemplo. ¿Quieres presentar tus servicios, mostrar productos o vender online?",["Presentar mi negocio","Catálogo digital","Tienda online"],[{label:"Ver precios publicados",action:"prices"}]),"web-profesional");
    }
    if (/\b(persona|humano|asesor|administrador|administracion|contactarte|contactar|whatsapp|telefono|llamar)\b/.test(s))
      return out("Puedes escribirnos por WhatsApp"+(cfg.whatsapp?" al "+cfg.whatsapp:"")+" o dejar tu nombre y contacto aquí. El equipo revisará tu consulta; no puedo confirmar un horario de respuesta.",["Dejar mis datos"],[{label:"Abrir WhatsApp",action:"whatsapp"},{label:"Dejar mi consulta",action:"contact"}]);
    if (/\b(correo|email|e mail)\b/.test(s)&&!topic)
      return out(cfg.email?"Nuestro correo de contacto es "+cfg.email+". También puedes enviar tu consulta desde el formulario de la web.":"Puedes dejar tu consulta en el formulario de la web y el equipo la recibirá.",[],[{label:"Enviar consulta",action:"request"}]);
    var selected=projects.find(function(p){var title=norm(p.titulo||p.title);return title.length>3&&(s.includes(title)||title.includes(s)&&s.length>7);});
    var listed=history.filter(function(m){return m.role==="assistant"&&m.project_ids;}).pop();
    if(!selected&&listed&&/^(el primero|la primera|el segundo|la segunda|el tercero|la tercera|1|2|3)$/.test(s)) {
      var index=/segund|^2$/.test(s)?1:/tercer|^3$/.test(s)?2:0;
      selected=projects.find(function(p){return String(p.id)===String(listed.project_ids[index]);});
    }
    if (selected) {
      var links=[{label:"Ver proyectos",action:"projects"}];
      if(selected.enlace_demo) links.unshift({label:"Ver demostración",url:selected.enlace_demo});
      if(selected.archivo_url||selected.enlace_descarga) links.push({label:"Descargar",url:selected.archivo_url||selected.enlace_descarga});
      return out((selected.titulo||selected.title)+": "+String(selected.descripcion||selected.text||"Consulta el detalle en nuestro portafolio.").slice(0,340)+ (selected.estado?"\nEstado: "+selected.estado+".":""),["Quiero algo similar","Solicitar propuesta"],links);
    }
    if(/\b(proyectos|portafolio|trabajos|ejemplos|desarrollos|demostracion|demo|descargar)\b/.test(s)) {
      if(!projects.length) return out("Puedes revisar los proyectos destacados y los prototipos disponibles en nuestra web. ¿Buscas una referencia para una página, tienda o sistema?",["Ver prototipo","Crear una página web","Sistema de gestión"],[{label:"Ver portafolio",action:"projects"}]);
      var visible=projects.slice(0,3);
      var result=out("Puedes revisar estos proyectos:\n"+visible.map(function(p,i){return (i+1)+". "+(p.titulo||p.title)+(p.estado?" · "+p.estado:"");}).join("\n")+"\n¿Cuál te interesa?",visible.map(function(p){return p.titulo||p.title;}),[{label:"Ver todo el portafolio",action:"projects"}]);
      result.project_ids=visible.map(function(p){return p.id;}); return result;
    }
    var ignored=/^(cuanto|cuesta|precio|precios|valor|valores|costo|cotizacion|cotizar|quiero|necesito|una|uno|un|de|la|el|para|por|y|en|que|mi|me|los|las|es|tiene|tienen|venden)$/;
    var words=s.split(" ").filter(function(w){return w.length>2&&!ignored.test(w);});
    var matches=products.map(function(p){var text=norm(p.nombre+" "+(p.categoria_nombre||"")+" "+(p.descripcion||""));return {p:p,score:words.filter(function(w){return text.split(" ").includes(w);}).length};}).filter(function(x){return x.score>0;}).sort(function(a,b){return b.score-a.score;});
    var price=/\b(precio|precios|cuanto|cuesta|cuestan|valor|valores|costo|tarifa|cobran)\b/.test(s)&&!/\b(tiempo|tarda|demora|plazo)\b/.test(s);
    if(price&&matches.length&&Number(matches[0].p.precio)>0) {
      var p=matches[0].p;
      return out("El precio publicado de «"+p.nombre+"» es "+clp(p.precio)+" CLP. Cualquier personalización o servicio adicional se cotiza por separado.",["Solicitar propuesta"],[{label:"Generar cotización PDF",action:"quote"},{label:"Ver catálogo",action:"catalog"}]);
    }
    if(price&&/^(web|tienda)$/.test(key))return tariffs();
    if(price) return out("El precio de "+(context?{web:"esa web",tienda:"esa tienda",gestion:"ese sistema",movil:"esa aplicación",integracion:"esa integración",datos:"ese trabajo con datos",soporte:"esa revisión"}[key]:"ese trabajo")+" se define según el alcance. "+(context?context.question:"¿Qué necesitas desarrollar o mejorar?"),context?context.chips:["Página web","Sistema de gestión","Necesito soporte"]);
    if(/\b(plazo|demora|tarda|entrega|cuando estaria|cuanto tiempo)\b/.test(s))
      return out("El plazo debe confirmarlo el equipo después de revisar el alcance y la disponibilidad. ¿Tienes una fecha objetivo?",["Dejar mis datos","Solicitar propuesta"]);
    if(/\b(cotiz|cotizar|cotizacion|presupuesto|propuesta|proforma)\b/.test(s))
      return out("Para cotizar a medida, necesito el tipo de proyecto, las funciones principales, cuántos usuarios lo utilizarán y si requiere integraciones. El equipo confirmará el precio final. Si buscas un producto del catálogo, también puedes generar un PDF con su valor publicado.",[],[{label:"Solicitar propuesta",action:"request"},{label:"Dejar mis datos aquí",action:"contact"},{label:"Cotizar catálogo (PDF)",action:"quote"}]);
    if (/\b(dejar mis datos|quiero que me contacten|contactenme)\b/.test(s))
      return out("Completa tu nombre y un correo o WhatsApp en el formulario de este chat. Se enviará también el resumen de tu consulta.",[],[{label:"Completar contacto",action:"contact"}]);
    if (/\b(gracias|muchas gracias|perfecto|excelente)\b/.test(s)) return out("De nada. Si quieres avanzar, puedes enviar tu consulta al equipo.",["Solicitar propuesta","Ver proyectos"]);
    if (key==="web"&&previous&&/^(para (?:mi |el )?(?:negocio|empresa|emprendimiento)|presentar(?: mi)? (?:negocio|empresa)|mostrar mis servicios|informativa|solo informacion|una sencilla)$/.test(s))
      return out("Para presentar tu negocio te recomendaría una página informativa. Podemos incluir tus servicios, información de contacto y un diseño adaptable a celulares. ¿Quieres ver el plan Emprendedor o el Profesional?",["Emprendedor","Profesional","Ver precios web"]);
    if (key==="web"&&previous&&/^(?:para vender|vender productos|quiero vender|ventas|venta de productos|vender por internet)$/.test(s))
      return out("Para vender podemos preparar un catálogo digital o una tienda online con carrito. ¿Quieres recibir pedidos por WhatsApp o necesitas un carrito y pagos en línea?",["Catálogo digital","Tienda online","Necesito integrar pagos"]);
    if (/\b(menos de|productos|pagos|negocio|terreno|codigos qr|clientes|mi web actual|algo similar)\b/.test(s)&&previous&&context) {
      var answer={web:"Podemos organizar la web en servicios, proyectos y contacto, con un panel para actualizar el contenido.",tienda:"Anoto ese alcance para la tienda. El catálogo y la gestión de pedidos se pueden preparar en una primera etapa.",gestion:"Ese proceso puede organizarse con formularios, responsables y reportes. Para definirlo conviene revisar cómo lo haces actualmente.",movil:"Esa función puede formar parte de la aplicación; hay que revisar el flujo de trabajo y los equipos que utilizarán.",integracion:"Ese es un buen punto de partida. El equipo debe revisar la API disponible y las credenciales de prueba.",datos:"El siguiente paso es revisar la estructura y el acceso a la base de datos.",soporte:"Puedes incluir una captura o el texto del error cuando te comuniques con el equipo."}[key];
      return out(answer+" ¿Quieres enviar estos antecedentes para que te contacten?",["Dejar mis datos","Solicitar propuesta"]);
    }
    if(topic) return out(topic.text+"\n"+topic.question,topic.chips);
    if(matches.length) return out("En el catálogo aparece «"+matches[0].p.nombre+"». "+String(matches[0].p.descripcion||"").slice(0,260),["Solicitar propuesta"],[{label:"Ver catálogo",action:"catalog"}]);
    if(/^(si|ok|dale|bueno|continuar)$/.test(s)&&previous)
      return out("Para continuar, puedes dejar tu contacto o enviar una solicitud con el detalle del proyecto.",[],[{label:"Dejar mi contacto",action:"contact"},{label:"Solicitar propuesta",action:"request"}]);
    return out("No tengo información suficiente para responder eso con precisión. ¿Tu consulta es sobre una web, un sistema o un problema técnico?",["Página web","Sistema de gestión","Problema técnico"]);
  }
  return {reply:reply,normalize:norm};
})();
if(typeof module!=="undefined"&&module.exports) module.exports=ASAssistant;
