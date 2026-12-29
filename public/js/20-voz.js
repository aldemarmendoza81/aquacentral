/* ==================== Registro por voz ====================
   El empleado dicta la operacion ("tres recargas de Carlos Perez") y el
   sistema la interpreta AQUI MISMO, sin enviar nada a ningun servidor de IA:
   el reconocimiento de voz es el del navegador y la interpretacion es este
   codigo. Nada se guarda hasta que el empleado revisa y confirma, porque en
   una planta hay ruido y un nombre mal entendido no puede convertirse en una
   venta silenciosa.
   Requiere Chrome (Android o computadora) y conexion a internet: el dictado
   viaja al reconocedor de Google. Sin internet el punto de venta normal
   sigue funcionando igual.
------------------------------------------------------------------- */
const VOZ = { rec:null, oyendo:false, filas:[], texto:'', nombreDictado:'', aviso:'', abierto:false };

function vozNorm(s){
  return (s||'').toString().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9\s]/g,' ')
    .replace(/\s+/g,' ').trim();
}
function vozEsc(s){
  return (s||'').toString().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
// Distancia de edicion: absorbe errores tipicos del dictado ("peres" por "perez").
function vozLev(a,b){
  if(a===b) return 0;
  if(Math.abs(a.length-b.length)>2) return 9;
  const m=a.length, n=b.length, d=[];
  for(let i=0;i<=m;i++) d[i]=[i];
  for(let j=0;j<=n;j++) d[0][j]=j;
  for(let i=1;i<=m;i++) for(let j=1;j<=n;j++){
    d[i][j] = Math.min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1] + (a[i-1]===b[j-1]?0:1));
  }
  return d[m][n];
}

const VOZ_NUM = {cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,
  diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,
  diecinueve:19,veinte:20,veintiun:21,veintiuno:21,veintidos:22,veintitres:23,veinticuatro:24,
  veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,
  cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100,docena:12,docenas:12};
const VOZ_DECENAS = ['treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];

// Palabras extra por producto. Las del catalogo se indexan solas, esto cubre
// como habla la gente de verdad en el negocio.
const VOZ_SINONIMOS = {
  recarga:['recarga','recargas','recargar','recargue','recargamos','relleno','rellenos','rellenar','llenado','llenados','llenar','llenada','llenadas','llenos'],
  desinfeccion:['desinfeccion','desinfecciones','desinfectar','desinfectado','desinfectados','lavado','lavados','lavar','limpieza','limpiar'],
  hielo:['hielo','hielos','bolsa de hielo','bolsas de hielo','bolsa hielo','bolsas hielo','funda de hielo','fundas de hielo'],
  botellon_nuevo:['botellon nuevo','botellones nuevos','botellon','botellones'],
  bot_12_nuevo:['botellon de doce','botellon de 12','botellones de doce','botellones de 12','botellon doce litros','botellon nuevo de doce','botellon nuevo de 12','botellon nuevo doce litros','botellones nuevos de doce'],
  bot_12_boca_ancha:['boca ancha','botellon boca ancha','botellones boca ancha'],
  bot_12_llave:['botellon de doce con llave','botellon 12 con llave'],
  bot_18_asa_llave:['asa dieciocho con llave','botellon asa 18 con llave'],
  bot_18_asa:['asa dieciocho','botellon asa 18','asa 18'],
  bot_tradicional_llave:['tradicional con llave','botellon tradicional'],
  pote_5:['pote de cinco','potes de cinco','pote de 5','potes de 5','pote cinco litros'],
  pote_15:['pote de litro y medio','potes de litro y medio','pote pequeno','potes pequenos','pote de uno cinco'],
  embudos:['embudo','embudos'],
  tapas:['tapa','tapas'],
  agarraderos:['agarradero','agarraderos','asa','asas']
};
// Palabras que por si solas no dicen si fue botellon nuevo o servicio.
const VOZ_DUDOSAS = {'botellon':1,'botellones':1,'asa':1,'asas':1};
const VOZ_VACIAS = {de:1,del:1,la:1,el:1,los:1,las:1,un:1,una:1,y:1,a:1,al:1,con:1,para:1,en:1,general:1,nuevo:1,nueva:1,litro:1,litros:1,l:1,bolsa:1,bolsas:1};

// Indice frase -> producto, ordenado de la frase mas larga a la mas corta para
// que "botellon nuevo 12 litro" gane sobre "botellon".
function vozIndice(){
  const out = [];
  const push = (frase, id, dudosa) => {
    const f = vozNorm(frase);
    if(!f) return;
    out.push({ f, t:f.split(' '), id, duda: dudosa ? '¿Era botellón nuevo o un servicio? Confírmalo' : '' });
  };
  productosActivos().forEach(p=>{
    const limpio = vozNorm(p.nombre).replace(/\bgeneral\b/g,'').trim();
    push(limpio, p.id, false);
    push(limpio + 's', p.id, false);
    (VOZ_SINONIMOS[p.id]||[]).forEach(s=>push(s, p.id, !!VOZ_DUDOSAS[vozNorm(s)]));
  });
  const vistos = new Set();
  return out.filter(e=>{ const k=e.f; if(vistos.has(k)) return false; vistos.add(k); return true; })
            .sort((a,b)=> b.t.length - a.t.length || b.f.length - a.f.length);
}

function vozLeerNumero(tks, i){
  const w = tks[i];
  if(/^\d+$/.test(w)) return { valor: parseInt(w,10), consume: 1 };
  if(VOZ_DECENAS.indexOf(w) >= 0 && tks[i+1]==='y' && VOZ_NUM[tks[i+2]] !== undefined){
    return { valor: VOZ_NUM[w] + VOZ_NUM[tks[i+2]], consume: 3 };
  }
  if(VOZ_NUM[w] !== undefined && w !== 'un' && w !== 'una' && w !== 'uno') return { valor: VOZ_NUM[w], consume: 1 };
  if(w === 'un' || w === 'una' || w === 'uno') return { valor: 1, consume: 1 };
  return null;
}
function vozLeerProducto(tks, i, idx){
  for(let len=4; len>=1; len--){
    if(i+len > tks.length) continue;
    const frase = tks.slice(i, i+len).join(' ');
    const hit = idx.find(e=>e.f === frase);
    if(hit) return { id: hit.id, consume: len, duda: hit.duda };
  }
  return null;
}

// Busca al cliente contra la lista real. Si dos se parecen, NO elige: avisa.
function vozDetectarCliente(t){
  const tks = t.split(' ');
  const cands = clientes.map(c=>{
    const nom = vozNorm(c.nombre);
    const partes = nom.split(' ').filter(p=>p.length>=3 && !VOZ_VACIAS[p]);
    let score = 0;
    if(nom && t.indexOf(nom) >= 0) score = 100;
    else if(partes.length){
      const hits = partes.filter(p => tks.some(w => w===p || (p.length>=5 && w.length>=4 && vozLev(w,p)<=1)));
      if(hits.length === partes.length) score = 92;
      else if(hits.length > 0) score = partes.length===1 ? 78 : 62;
    }
    return { id:c.id, nombre:c.nombre, score };
  }).filter(c=>c.score >= 60).sort((a,b)=>b.score-a.score);

  if(!cands.length) return { id:null, aviso:'', cands:[] };
  const mejor = cands[0], segundo = cands[1];
  // Dos clientes parecidos: no se adivina, se pregunta.
  if(segundo && (mejor.score - segundo.score) < 12){
    return { id:null, cands, aviso:'Hay dos clientes que suenan parecido: «'+mejor.nombre+'» y «'+segundo.nombre+'». Escoge tú cuál era.' };
  }
  if(mejor.score >= 80) return { id: mejor.id, cands, aviso:'' };
  // Coincidencia parcial («la panadería», «Carlos») pero es el único que encaja:
  // se propone marcado, y el empleado lo cambia si se equivocó.
  return { id: mejor.id, cands, aviso:'Entendí que era «'+mejor.nombre+'». Si no es, cámbialo antes de registrar.' };
}

// Nombre que se dicto cuando no coincide con ningun cliente registrado.
function vozNombreDictado(tks, idx){
  const marcas = ['cliente','senor','senora','senorita','dona','don','para','de'];
  for(let i=tks.length-1; i>=0; i--){
    if(marcas.indexOf(tks[i]) < 0) continue;
    const trozo = [];
    for(let j=i+1; j<Math.min(i+4, tks.length); j++){
      const w = tks[j];
      if(VOZ_VACIAS[w] || /^\d+$/.test(w) || VOZ_NUM[w] !== undefined) break;
      if(vozLeerProducto(tks, j, idx)) break;
      trozo.push(w);
    }
    if(trozo.length) return trozo.map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
  }
  return '';
}

function vozParsear(bruto){
  const idx = vozIndice();
  let t = vozNorm(bruto)
    .replace(/^(aqua|agua|acua|aku|aqui)\s+central\s*/,'')
    .replace(/^(aquacentral|aguacentral)\s*/,'')
    .replace(/^(ok|oye|hey|epa)\s+/,'');
  const tks = t.split(' ').filter(Boolean);

  const recepcion = /\b(recibi|recibimos|recibio|recibieron|dejo|dejaron|deja|dejan|trajo|trajeron|traje|quedaron)\b/.test(t);
  const credito  = /\b(credito|fiado|fiao|fiados|anotado|anotale|apuntado)\b/.test(t) && !/\bcontado\b/.test(t);

  const crudas = [];
  let qty = null, i = 0;
  while(i < tks.length){
    const n = vozLeerNumero(tks, i);
    if(n){ qty = n.valor; i += n.consume; continue; }
    const p = vozLeerProducto(tks, i, idx);
    if(p){ crudas.push({ prod:p.id, cant: qty || 1, duda: recepcion ? '' : p.duda }); qty = null; i += p.consume; continue; }
    i++;
  }

  const cli = vozDetectarCliente(t);
  let filas;

  if(recepcion){
    // Recepcion de botellones del cliente: no es una venta, es dejarlos en planta.
    const hayR = crudas.some(f=>f.prod==='recarga');
    const hayD = crudas.some(f=>f.prod==='desinfeccion');
    let cant = crudas.reduce((m,f)=>Math.max(m, f.cant), 0);
    if(!cant){ const pn = tks.map((w,j)=>vozLeerNumero(tks,j)).find(Boolean); cant = pn ? pn.valor : 1; }
    const serv = (hayR && hayD) ? 'recarga_desinfeccion' : (hayD ? 'desinfeccion' : 'recarga');
    filas = [{ prod:serv, cant, cliente: cli.id, tipo:'recepcion', duda:'' }];
  }else{
    let lista = crudas;
    const servicios = lista.filter(f=>f.prod==='recarga' || f.prod==='desinfeccion');
    const botellones = lista.filter(f=>f.duda && f.prod==='botellon_nuevo');
    if(servicios.length && botellones.length){
      // «recarga y desinfección de seis botellones»: el 6 es la cantidad del
      // servicio, no seis botellones nuevos vendidos.
      const n = botellones.reduce((m,f)=>Math.max(m,f.cant),0);
      servicios.forEach(f=>{ if(f.cant === 1 && n > 1) f.cant = n; });
      lista = lista.filter(f=>botellones.indexOf(f) < 0);
    }
    filas = lista.map(f=>({ prod:f.prod, cant:f.cant, cliente: cli.id, tipo: credito ? 'credito' : 'contado', duda:f.duda }));
  }

  return {
    filas,
    aviso: cli.aviso,
    nombreDictado: cli.cands.length ? '' : vozNombreDictado(tks, idx),
    puntaje: filas.length * 10 + (cli.id ? 5 : 0)
  };
}

/* ---------- Escucha ---------- */
function vozSoportado(){ return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

function vozAbrir(){
  VOZ.abierto = true;
  VOZ.filas = []; VOZ.texto = ''; VOZ.aviso = ''; VOZ.nombreDictado = '';
  openModal('modal-voz');
  vozRender();
  if(!vozSoportado()){
    vozEstado('Este navegador no reconoce voz', false);
    document.getElementById('voz-texto').innerHTML =
      'El dictado necesita <b>Google Chrome</b> en el telefono o en la computadora. Abre AquaCentral en Chrome y vuelve a intentarlo.';
    const b = document.getElementById('voz-btn-repetir'); if(b) b.style.display = 'none';
    return;
  }
  vozEscuchar();
}
function vozCerrar(){
  VOZ.abierto = false;
  vozDetener();
  closeModal('modal-voz');
}
function vozDetener(){
  if(VOZ.rec){ try{ VOZ.rec.abort(); }catch(e){} VOZ.rec = null; }
  VOZ.oyendo = false;
  const fab = document.getElementById('voz-fab'); if(fab) fab.classList.remove('oyendo');
}
function vozEstado(txt, oyendo){
  const caja = document.getElementById('voz-estado'), t = document.getElementById('voz-estado-txt');
  if(t) t.textContent = txt;
  if(caja) caja.className = 'voz-estado' + (oyendo ? ' oyendo' : '');
  const fab = document.getElementById('voz-fab');
  if(fab) fab.classList.toggle('oyendo', !!oyendo);
}
function vozEscuchar(){
  if(!vozSoportado()) return;
  vozDetener();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SR();
  rec.lang = 'es-VE';
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 3;
  VOZ.rec = rec; VOZ.oyendo = true;
  VOZ.filas = []; VOZ.aviso = ''; VOZ.nombreDictado = ''; VOZ.texto = '';
  vozRender();
  vozEstado('Escuchando... habla normal', true);

  rec.onresult = (ev)=>{
    const res = ev.results[ev.results.length - 1];
    if(!res.isFinal){
      const parcial = res[0].transcript;
      const caja = document.getElementById('voz-texto');
      if(caja) caja.innerHTML = '<span style="color:var(--text-3)">' + vozEsc(parcial) + '…</span>';
      return;
    }
    // Se prueban las alternativas del reconocedor y se queda la que mejor
    // encaja con el catalogo y los clientes: en planta hay ruido.
    let mejor = null;
    for(let k=0; k<res.length; k++){
      const p = vozParsear(res[k].transcript);
      p.bruto = res[k].transcript;
      if(!mejor || p.puntaje > mejor.puntaje) mejor = p;
    }
    VOZ.texto = mejor.bruto;
    VOZ.filas = mejor.filas;
    VOZ.aviso = mejor.aviso;
    VOZ.nombreDictado = mejor.nombreDictado;
    VOZ.oyendo = false;
    vozEstado(mejor.filas.length ? 'Revisa y confirma' : 'No entendí ninguna operación', false);
    vozRender();
  };
  rec.onerror = (ev)=>{
    VOZ.oyendo = false;
    const msgs = {
      'not-allowed':'Chrome no tiene permiso para el micrófono. Dale permiso al sitio y vuelve a intentar.',
      'service-not-allowed':'Chrome no tiene permiso para el micrófono. Dale permiso al sitio y vuelve a intentar.',
      'no-speech':'No se escuchó nada. Acércate al teléfono y díctalo otra vez.',
      'audio-capture':'No se encontró micrófono en este equipo.',
      'network':'El dictado necesita internet. Sin conexión usa el punto de venta normal.'
    };
    vozEstado(msgs[ev.error] || ('No se pudo escuchar (' + ev.error + ')'), false);
    vozRender();
  };
  rec.onend = ()=>{
    if(VOZ.oyendo){ VOZ.oyendo = false; vozEstado('Listo', false); vozRender(); }
    const fab = document.getElementById('voz-fab'); if(fab) fab.classList.remove('oyendo');
  };
  try{ rec.start(); }
  catch(e){ vozEstado('No se pudo iniciar el micrófono', false); }
}

/* ---------- Revision ---------- */
const VOZ_SERVICIOS_REC = { recarga:'Recarga', desinfeccion:'Desinfección', recarga_desinfeccion:'Recarga + desinfección' };

function vozEtiqueta(id){ return VOZ_SERVICIOS_REC[id] || etiquetaOp(id); }

function vozOpcionesCliente(sel){
  return '<option value=""'+(!sel?' selected':'')+'>Cliente de mostrador</option>' +
    clientes.map(c=>'<option value="'+c.id+'"'+(sel===c.id?' selected':'')+'>'+vozEsc(c.nombre)+(c.formaPago==='credito'?' (crédito)':'')+'</option>').join('');
}

function vozRender(){
  const cuerpo = document.getElementById('voz-cuerpo');
  const cajaTxt = document.getElementById('voz-texto');
  const btnG = document.getElementById('voz-btn-guardar');
  if(!cuerpo) return;

  if(cajaTxt && VOZ.texto) cajaTxt.innerHTML = 'Escuche: <b>' + vozEsc(VOZ.texto) + '</b>';
  else if(cajaTxt && !VOZ.oyendo && !VOZ.texto) cajaTxt.innerHTML = '&mdash;';

  if(!VOZ.filas.length){
    cuerpo.innerHTML = VOZ.texto
      ? '<div class="empty">No reconocí ningún producto ahí. Prueba diciendo la cantidad y el servicio, por ejemplo «tres recargas de Carlos Pérez».</div>'
      : '';
    if(btnG) btnG.style.display = 'none';
    return;
  }

  let html = '';
  VOZ.filas.forEach((f, i)=>{
    const esRec = f.tipo === 'recepcion';
    const opsProd = esRec
      ? Object.keys(VOZ_SERVICIOS_REC).map(k=>'<option value="'+k+'"'+(f.prod===k?' selected':'')+'>'+VOZ_SERVICIOS_REC[k]+'</option>').join('')
      : productosActivos().map(p=>'<option value="'+p.id+'"'+(f.prod===p.id?' selected':'')+'>'+vozEsc(p.nombre)+'</option>').join('');
    html += '<div class="voz-fila'+(f.duda?' duda':'')+'">' +
      '<div class="lin">' +
        '<input class="qty" type="number" min="1" value="'+f.cant+'" onchange="vozSet('+i+',\'cant\',this.value)">' +
        '<select onchange="vozSet('+i+',\'prod\',this.value)">'+opsProd+'</select>' +
        '<button class="quitar" onclick="vozQuitar('+i+')" title="Quitar">&times;</button>' +
      '</div>' +
      '<div class="lin">' +
        '<select onchange="vozSet('+i+',\'cliente\',this.value)">' + vozOpcionesCliente(f.cliente) + '</select>' +
        '<select onchange="vozSet('+i+',\'tipo\',this.value)">' +
          '<option value="contado"'+(f.tipo==='contado'?' selected':'')+'>Cobrado de contado</option>' +
          '<option value="credito"'+(f.tipo==='credito'?' selected':'')+'>A crédito</option>' +
          '<option value="recepcion"'+(f.tipo==='recepcion'?' selected':'')+'>Recibido en planta</option>' +
        '</select>' +
      '</div>' +
      (f.duda ? '<p class="voz-aviso">'+vozEsc(f.duda)+'</p>' : '') +
    '</div>';
  });

  if(VOZ.aviso) html += '<p class="voz-aviso" style="margin:2px 0 10px">'+vozEsc(VOZ.aviso)+'</p>';
  if(VOZ.nombreDictado){
    html += '<p class="voz-aviso" style="margin:2px 0 10px">No tengo registrado a «'+vozEsc(VOZ.nombreDictado)+'». ' +
      '<a href="javascript:void(0)" onclick="vozCrearCliente()" style="color:var(--blue-700)">Crearlo ahora</a> o déjalo como mostrador.</p>';
  }
  cuerpo.innerHTML = html;
  if(btnG) btnG.style.display = '';
}

function vozSet(i, campo, valor){
  const f = VOZ.filas[i]; if(!f) return;
  if(campo === 'cant') f.cant = Math.max(1, Number(valor)||1);
  else f[campo] = valor;
  if(campo === 'tipo'){
    if(valor === 'recepcion' && !VOZ_SERVICIOS_REC[f.prod]) f.prod = 'recarga';
    if(valor !== 'recepcion' && VOZ_SERVICIOS_REC[f.prod] && !producto(f.prod)) f.prod = 'recarga';
  }
  if(campo === 'prod' || campo === 'cliente') f.duda = '';
  vozRender();
}
function vozQuitar(i){ VOZ.filas.splice(i,1); vozRender(); }

async function vozCrearCliente(){
  const nombre = VOZ.nombreDictado; if(!nombre) return;
  const r = await agregarRegistros(tk('clientes'), {id:uid(), nombre, telefono:'', tipo:'residencial', formaPago:'contado', cicloPago:null, creado:hoyISO()});
  if(!r) return;
  clientes = r;
  const nuevo = clientes.find(c=>c.nombre === nombre);
  if(nuevo) VOZ.filas.forEach(f=>{ if(!f.cliente) f.cliente = nuevo.id; });
  VOZ.nombreDictado = ''; VOZ.aviso = '';
  showToast('Cliente «'+nombre+'» creado');
  vozRender();
}

async function vozGuardar(){
  if(!VOZ.filas.length) return;
  const ventasNuevas = [], movsNuevos = [], encsNuevos = [];
  const avisosStock = [];

  for(const f of VOZ.filas){
    if(f.tipo === 'recepcion'){
      if(!f.cliente){ showToast('Los botellones recibidos tienen que quedar a nombre de un cliente'); return; }
      encsNuevos.push({id:uid(), clienteId:f.cliente, servicio:f.prod, cantidad:f.cant, listos:0, entregados:0, fecha:new Date().toISOString(), nota:'Registrado por voz'});
      continue;
    }
    const prod = producto(f.prod);
    if(!prod){ showToast('Un renglón quedó sin producto válido'); return; }
    if(!(Number(prod.precio) > 0)){ showToast('«'+prod.nombre+'» no tiene precio. Configúralo en Administrador.'); return; }
    if(!TASA_BCV){ showToast('Esperando la tasa del día, intenta en unos segundos'); return; }
    const esCredito = f.tipo === 'credito' || clienteEsCredito(f.cliente);
    if(esCredito && !f.cliente){ showToast('Una venta a crédito necesita cliente'); return; }
    if(prod.stock){
      const disp = existencia(prod.id);
      if(f.cant > disp) avisosStock.push('• '+prod.nombre+': hay '+disp+' y vas a sacar '+f.cant);
    }
    ventasNuevas.push({id:uid(), clienteId:f.cliente||null, fecha:new Date().toISOString(), operador:'Empleado',
      operacion:prod.id, cantidad:f.cant, total:f.cant*precioBsOp(prod.id), pagada:!esCredito, tasa:TASA_BCV});
    if(prod.stock){
      movsNuevos.push({id:uid(), prod:prod.id, tipo:'salida_venta', cantidad:f.cant, fecha:new Date().toISOString(),
        origen:'voz', nota:'Venta por voz' + (f.cliente ? ' a ' + nombreCliente(f.cliente) : ' de mostrador')});
    }
  }

  if(avisosStock.length){
    if(!confirm('El inventario no alcanza:\n\n' + avisosStock.join('\n') + '\n\nSi continúas quedará en negativo. ¿Registrar igual?')) return;
  }

  if(ventasNuevas.length){ const r = await agregarRegistros(tk('ventas'), ...ventasNuevas); if(!r) return; ventas = r; }
  if(movsNuevos.length){ const r = await agregarRegistros(tk('mov_inventario'), ...movsNuevos); if(r) movInv = r; }
  if(encsNuevos.length){ const r = await agregarRegistros(tk('encargos'), ...encsNuevos); if(!r) return; encargos = r; }

  const n = ventasNuevas.length + encsNuevos.length;
  showToast(n === 1 ? 'Operación registrada' : n + ' operaciones registradas');
  vozCerrar();
  renderAll();
}

