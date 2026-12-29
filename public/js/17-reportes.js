// ---------- Reportes: cuenta diaria y mensual con historial ----------
// El historial NUNCA se borra: cada venta, gasto y pago queda guardado con su
// fecha en Supabase. Lo que antes faltaba era poder VERLO: sólo se mostraba
// "hoy" y "últimos 30 días". Aquí se agrega el calendario para consultar
// cualquier día pasado y cualquier mes, más impresión/PDF de respaldo.
let repTab = 'diario';
let repDiaSel = null;                       // día abierto en cuenta diaria
let repCalAnio = null, repCalMes = null;    // mes visible en el calendario
let repAnioSel = null, repMesSel = null;    // mes abierto en cuenta mensual

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const MESES_CORTO = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const DIAS_SEM = ['Do','Lu','Ma','Mi','Ju','Vi','Sa'];
const DIAS_LARGO = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

function isoDe(a,m,d){ return a + '-' + String(m+1).padStart(2,'0') + '-' + String(d).padStart(2,'0'); }
function fechaLarga(iso){
  const p = iso.split('-').map(Number);
  const dow = new Date(p[0], p[1]-1, p[2]).getDay();
  return DIAS_LARGO[dow] + ' ' + p[2] + ' de ' + MESES[p[1]-1] + ' de ' + p[0];
}
function fmtCorto(n){
  n = Number(n)||0;
  if(!n) return '';
  if(n>=1000000) return (n/1000000).toFixed(1).replace('.',',')+'M';
  if(n>=1000) return (n/1000).toFixed(n<10000?1:0).replace('.',',')+'k';
  return String(Math.round(n));
}
// USD histórico: usa la tasa guardada el día del movimiento, no la de hoy.
function usdDe(monto, reg){
  const t = (reg && reg.tasa) || TASA_BCV;
  return t ? Number(monto||0)/t : 0;
}
function fmtUsdVal(usd){
  if(!usd) return '';
  return ' <span style="color:var(--text-3);font-weight:400;font-size:0.75em">($' +
    Number(usd).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) + ')</span>';
}
function statMini(valor, etiqueta, usd, color){
  const bg = color ? ' style="background:var(--'+color+'-50)"' : '';
  const fg = color ? ' style="color:var(--'+color+'-600)"' : '';
  return '<div class="mini-stat"'+bg+'><div class="v"'+fg+'>'+fmtBs(valor)+fmtUsdVal(usd)+
         '</div><div class="l"'+fg+'>'+etiqueta+'</div></div>';
}
function nombreClienteSeguro(id){ return id ? nombreCliente(id) : 'Mostrador'; }

// Índice { 'YYYY-MM-DD': totales } construido desde los datos crudos.
function indiceDiario(){
  const idx = {};
  const get = iso => idx[iso] || (idx[iso] = {vendido:0,contado:0,cobrado:0,gastos:0,nVentas:0,
    botellones:0,recargas:0,hielo:0,desinfecciones:0,usdVendido:0,usdCobrado:0,usdGastos:0,
    porProducto:{}});
  ventas.forEach(v=>{
    const iso = diaDe(v); if(!iso) return;
    const d = get(iso);
    d.vendido += v.total; d.usdVendido += usdDe(v.total,v); d.nVentas++;
    if(v.pagada !== false){ d.contado += v.total; d.cobrado += v.total; d.usdCobrado += usdDe(v.total,v); }
    // Desglose por producto: se arma solo con lo que realmente se vendio, asi
    // sirve igual con 4 productos que con 40.
    const pp = d.porProducto[v.operacion] || (d.porProducto[v.operacion] = {cantidad:0, monto:0});
    pp.cantidad += Number(v.cantidad)||0;
    pp.monto += Number(v.total)||0;
    if(v.operacion==='botellon_nuevo') d.botellones += v.cantidad;
    if(v.operacion==='recarga') d.recargas += v.cantidad;
    if(v.operacion==='hielo') d.hielo += v.cantidad;
    if(v.operacion==='desinfeccion') d.desinfecciones += v.cantidad;
  });
  pagosCredito.forEach(p=>{
    const iso = diaDe(p); if(!iso) return;
    const d = get(iso); d.cobrado += p.monto; d.usdCobrado += usdDe(p.monto,p);
  });
  gastos.forEach(g=>{
    const iso = diaDe(g); if(!iso) return;
    const d = get(iso); d.gastos += g.monto; d.usdGastos += usdDe(g.monto,g);
  });
  return idx;
}

function cambiarTabReporte(tab){ repTab = tab; renderReportesView(); }
function seleccionarDiaReporte(iso){ repDiaSel = iso; renderReportesView(); }
function moverMesCalendario(delta){
  let m = repCalMes + delta, a = repCalAnio;
  if(m < 0){ m = 11; a--; } else if(m > 11){ m = 0; a++; }
  const hoy = hoyISO();
  if(a > Number(hoy.slice(0,4)) || (a === Number(hoy.slice(0,4)) && m > Number(hoy.slice(5,7))-1)) return;
  repCalAnio = a; repCalMes = m; renderReportesView();
}
function moverAnioReporte(delta){
  const a = repAnioSel + delta;
  if(a > Number(hoyISO().slice(0,4))) return;
  repAnioSel = a; renderReportesView();
}
function seleccionarMesReporte(m){ repMesSel = m; renderReportesView(); }
function verDiaDesdeMes(iso){
  repTab = 'diario'; repDiaSel = iso;
  repCalAnio = Number(iso.slice(0,4)); repCalMes = Number(iso.slice(5,7))-1;
  renderReportesView();
  const el = document.getElementById('view-reportes');
  if(el) el.scrollIntoView({behavior:'smooth', block:'start'});
}

function renderReportesView(){
  const hoy = hoyISO();
  if(!repDiaSel) repDiaSel = hoy;
  if(repCalAnio === null){ repCalAnio = Number(hoy.slice(0,4)); repCalMes = Number(hoy.slice(5,7))-1; }
  if(repAnioSel === null){ repAnioSel = Number(hoy.slice(0,4)); repMesSel = Number(hoy.slice(5,7))-1; }

  const tD = document.getElementById('rep-tab-diario'), tM = document.getElementById('rep-tab-mensual');
  if(!tD) return;
  tD.className = 'tab-btn' + (repTab==='diario' ? ' active' : '');
  tM.className = 'tab-btn' + (repTab==='mensual' ? ' active' : '');
  document.getElementById('rep-panel-diario').style.display = repTab==='diario' ? 'block' : 'none';
  document.getElementById('rep-panel-mensual').style.display = repTab==='mensual' ? 'block' : 'none';

  const idx = indiceDiario();
  if(repTab === 'diario'){ renderCalendarioDiario(idx); renderDetalleDia(idx); }
  else { renderSelectorMeses(idx); renderDetalleMes(idx); }
}

function renderCalendarioDiario(idx){
  const hoy = hoyISO();
  const anioHoy = Number(hoy.slice(0,4)), mesHoy = Number(hoy.slice(5,7))-1;
  const primerDow = new Date(repCalAnio, repCalMes, 1).getDay();
  const nDias = new Date(repCalAnio, repCalMes+1, 0).getDate();
  let celdas = '', totalMes = 0;
  for(let i=0;i<primerDow;i++) celdas += '<div class="cal-vacio"></div>';
  for(let d=1; d<=nDias; d++){
    const iso = isoDe(repCalAnio, repCalMes, d);
    const dat = idx[iso];
    if(dat) totalMes += dat.cobrado;
    const futuro = iso > hoy;
    celdas += '<button class="cal-dia' + (iso===repDiaSel?' sel':'') + (iso===hoy?' hoy':'') +
      (futuro?' futuro':'') + '"' + (futuro?' disabled':'') +
      ' onclick="seleccionarDiaReporte(\'' + iso + '\')" title="' + fechaLarga(iso) + '">' +
      '<span class="n">' + d + '</span><span class="m">' + (dat ? fmtCorto(dat.cobrado) : '') + '</span></button>';
  }
  const sigBloqueado = (repCalAnio > anioHoy) || (repCalAnio === anioHoy && repCalMes >= mesHoy);
  document.getElementById('rep-calendario').innerHTML =
    '<div class="cal-nav">' +
      '<button class="icon-btn" onclick="moverMesCalendario(-1)">‹</button>' +
      '<div class="cal-titulo">' + MESES[repCalMes] + ' ' + repCalAnio + '</div>' +
      '<button class="icon-btn" onclick="moverMesCalendario(1)"' + (sigBloqueado?' disabled style="opacity:.35"':'') + '>›</button>' +
    '</div>' +
    '<div class="cal-grid cal-head">' + DIAS_SEM.map(d=>'<div>'+d+'</div>').join('') + '</div>' +
    '<div class="cal-grid">' + celdas + '</div>' +
    '<p class="cal-pie">La cifra bajo cada día es lo <strong>cobrado</strong> ese día.<br>Cobrado en ' +
      MESES[repCalMes] + ': <strong>' + fmtBs(totalMes) + '</strong></p>';
}

// Desglose de lo vendido por producto, ordenado de mayor a menor monto.
function filasDesglose(porProducto){
  const ids = Object.keys(porProducto).sort((a,b)=>porProducto[b].monto - porProducto[a].monto);
  if(!ids.length) return '<tr><td colspan="3" class="empty">Sin ventas</td></tr>';
  return ids.map(id=>
    '<tr><td>' + etiquetaOp(id) + '</td>' +
    '<td style="text-align:right">' + porProducto[id].cantidad + '</td>' +
    '<td style="text-align:right">' + fmtBs(porProducto[id].monto) + '</td></tr>'
  ).join('');
}

function renderDetalleDia(idx){
  const iso = repDiaSel;
  const d = idx[iso] || {vendido:0,contado:0,cobrado:0,gastos:0,nVentas:0,botellones:0,recargas:0,hielo:0,desinfecciones:0,usdVendido:0,usdCobrado:0,usdGastos:0,porProducto:{}};
  const v = ventas.filter(x=>diaDe(x)===iso).sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
  const g = gastos.filter(x=>diaDe(x)===iso).sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
  const p = pagosCredito.filter(x=>diaDe(x)===iso).sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
  const aCredito = d.vendido - d.contado;
  const neto = d.cobrado - d.gastos;
  const hora = f => { try{ return new Date(f).toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'}); }catch(e){ return '—'; } };
  const montoOp = op => v.filter(x=>x.operacion===op).reduce((s,x)=>s+x.total,0);

  let cuerpo;
  if(!v.length && !g.length && !p.length){
    cuerpo = '<div class="empty">No se registró ningún movimiento este día.</div>';
  }else{
    const filasProd = filasDesglose(d.porProducto || {});

    const filasVentas = v.map(x =>
      '<tr><td>' + hora(x.fecha) + '</td><td>' + nombreClienteSeguro(x.clienteId) + '</td><td>' + etiquetaOp(x.operacion) +
      '</td><td style="text-align:right">' + x.cantidad + '</td><td style="text-align:right">' + fmtBs(x.total) +
      '</td><td style="text-align:right">' + (x.pagada===false ? '<span class="badge amber">Crédito</span>' : '<span class="badge green">Contado</span>') +
      '</td></tr>').join('');

    const bloqueVentas = v.length ?
      '<div class="rep-bloque"><p class="section-title">Ventas del día (' + v.length + ')</p><table><thead><tr>' +
      '<th>Hora</th><th>Cliente</th><th>Operación</th><th style="text-align:right">Cant.</th>' +
      '<th style="text-align:right">Monto</th><th style="text-align:right">Pago</th></tr></thead><tbody>' +
      filasVentas + '</tbody></table></div>' : '';

    const bloquePagos = p.length ?
      '<div class="rep-bloque"><p class="section-title">Pagos de crédito recibidos</p><table><thead><tr>' +
      '<th>Hora</th><th>Cliente</th><th style="text-align:right">Monto</th></tr></thead><tbody>' +
      p.map(x=>'<tr><td>'+hora(x.fecha)+'</td><td>'+nombreClienteSeguro(x.clienteId)+'</td><td style="text-align:right">'+fmtBs(x.monto)+'</td></tr>').join('') +
      '</tbody></table></div>' : '';

    const bloqueGastos = g.length ?
      '<div class="rep-bloque"><p class="section-title">Gastos del día</p><table><thead><tr>' +
      '<th>Descripción</th><th>Categoría</th><th style="text-align:right">Monto</th></tr></thead><tbody>' +
      g.map(x=>'<tr><td>'+(x.descripcion||'—')+'</td><td>'+x.categoria+'</td><td style="text-align:right">'+fmtBs(x.monto)+'</td></tr>').join('') +
      '</tbody></table></div>' : '';

    cuerpo =
      '<div class="grid grid-4" style="margin-bottom:14px">' +
        statMini(d.vendido, 'Vendido', d.usdVendido) +
        statMini(d.cobrado, 'Caja (cobrado)', d.usdCobrado, 'green') +
        statMini(d.gastos, 'Gastos', d.usdGastos, 'red') +
        statMini(neto, 'Neto del día', d.usdCobrado - d.usdGastos, 'blue') +
      '</div>' +
      (aCredito ? '<p style="font-size:12px;color:var(--amber-600);background:var(--amber-50);padding:8px 10px;border-radius:8px;margin:0 0 14px">Vendido a crédito este día (aún por cobrar): <strong>' + fmtBs(aCredito) + '</strong></p>' : '') +
      '<table><thead><tr><th>Producto</th><th style="text-align:right">Cantidad</th><th style="text-align:right">Monto</th></tr></thead><tbody>' +
      filasProd + '</tbody></table>' + bloqueVentas + bloquePagos + bloqueGastos;
  }

  document.getElementById('rep-dia-detalle').innerHTML =
    '<div class="rep-head">' +
      '<div><p class="section-title" style="margin-bottom:3px">Cuenta diaria</p>' +
      '<h2 class="rep-fecha">' + fechaLarga(iso) + (iso===hoyISO()?' <span class="badge blue" style="vertical-align:middle">Hoy</span>':'') + '</h2></div>' +
      '<button class="ghost no-print" style="white-space:nowrap" onclick="imprimirElemento(\'rep-dia-detalle\',\'Cuenta diaria — ' + fechaLarga(iso) + '\')">🖨 Imprimir / PDF</button>' +
    '</div>' + cuerpo;
}

function renderSelectorMeses(idx){
  const hoy = hoyISO();
  const anioHoy = Number(hoy.slice(0,4)), mesHoy = Number(hoy.slice(5,7))-1;
  const tot = []; for(let i=0;i<12;i++) tot.push(0);
  let totalAnio = 0;
  Object.keys(idx).forEach(iso=>{
    if(Number(iso.slice(0,4)) === repAnioSel){
      const m = Number(iso.slice(5,7))-1;
      tot[m] += idx[iso].cobrado; totalAnio += idx[iso].cobrado;
    }
  });
  let celdas = '';
  for(let m=0;m<12;m++){
    const futuro = repAnioSel > anioHoy || (repAnioSel === anioHoy && m > mesHoy);
    celdas += '<button class="mes-btn' + (m===repMesSel?' sel':'') + (futuro?' futuro':'') + '"' +
      (futuro?' disabled':'') + ' onclick="seleccionarMesReporte(' + m + ')">' +
      '<div class="mn">' + MESES_CORTO[m] + '</div><div class="mv">' + fmtCorto(tot[m]) + '</div></button>';
  }
  document.getElementById('rep-selector-meses').innerHTML =
    '<div class="cal-nav">' +
      '<button class="icon-btn" onclick="moverAnioReporte(-1)">‹</button>' +
      '<div class="cal-titulo">' + repAnioSel + '</div>' +
      '<button class="icon-btn" onclick="moverAnioReporte(1)"' + (repAnioSel>=anioHoy?' disabled style="opacity:.35"':'') + '>›</button>' +
    '</div>' +
    '<div class="mes-grid">' + celdas + '</div>' +
    '<p class="cal-pie">Cobrado en ' + repAnioSel + ': <strong>' + fmtBs(totalAnio) + '</strong></p>';
}

function renderDetalleMes(idx){
  const pref = repAnioSel + '-' + String(repMesSel+1).padStart(2,'0');
  const dias = Object.keys(idx).filter(k=>k.indexOf(pref)===0).sort();
  const t = {vendido:0,contado:0,cobrado:0,gastos:0,nVentas:0,botellones:0,recargas:0,hielo:0,desinfecciones:0,usdVendido:0,usdCobrado:0,usdGastos:0};
  const porProductoMes = {};
  dias.forEach(k=>{
    const x=idx[k];
    for(const p in t) t[p] += x[p];
    const pp = x.porProducto || {};
    Object.keys(pp).forEach(id=>{
      const acc = porProductoMes[id] || (porProductoMes[id] = {cantidad:0, monto:0});
      acc.cantidad += pp[id].cantidad; acc.monto += pp[id].monto;
    });
  });
  const aCredito = t.vendido - t.contado;
  const neto = t.cobrado - t.gastos;
  const titulo = MESES[repMesSel] + ' ' + repAnioSel;

  const ventasMes = ventas.filter(v=>diaDe(v).indexOf(pref)===0);
  const clientesActivos = new Set(ventasMes.map(v=>v.clienteId).filter(Boolean)).size;
  const montoOpMes = op => ventasMes.filter(x=>x.operacion===op).reduce((s,x)=>s+x.total,0);

  let cuerpo;
  if(!dias.length){
    cuerpo = '<div class="empty">No hay movimientos registrados en ' + titulo + '.</div>';
  }else{
    const filasDias = dias.map(k=>{
      const x = idx[k];
      const dd = Number(k.slice(8,10));
      const dow = DIAS_SEM[new Date(repAnioSel, repMesSel, dd).getDay()];
      return '<tr><td>' + dow + ' ' + dd + '</td>' +
        '<td style="text-align:right">' + x.nVentas + '</td>' +
        '<td style="text-align:right">' + fmtBs(x.vendido) + '</td>' +
        '<td style="text-align:right;color:var(--green-600);font-weight:600">' + fmtBs(x.cobrado) + '</td>' +
        '<td style="text-align:right">' + fmtBs(x.gastos) + '</td>' +
        '<td style="text-align:right">' + fmtBs(x.cobrado - x.gastos) + '</td>' +
        '<td style="text-align:right"><button class="ghost no-print" style="padding:4px 10px;font-size:11px" onclick="verDiaDesdeMes(\'' + k + '\')">Ver</button></td></tr>';
    }).join('');

    cuerpo =
      '<div class="grid grid-4" style="margin-bottom:14px">' +
        statMini(t.vendido, 'Vendido en el mes', t.usdVendido) +
        statMini(t.cobrado, 'Caja (cobrado)', t.usdCobrado, 'green') +
        statMini(t.gastos, 'Gastos', t.usdGastos, 'red') +
        statMini(neto, 'Ganancia estimada', t.usdCobrado - t.usdGastos, 'blue') +
      '</div>' +
      (aCredito ? '<p style="font-size:12px;color:var(--amber-600);background:var(--amber-50);padding:8px 10px;border-radius:8px;margin:0 0 14px">Vendido a crédito en el mes (aún por cobrar): <strong>' + fmtBs(aCredito) + '</strong></p>' : '') +
      '<table><thead><tr><th>Resumen del mes</th><th style="text-align:right">Cantidad</th><th style="text-align:right">Monto</th></tr></thead><tbody>' +
        filasDesglose(porProductoMes) +
        '<tr><td>Ventas registradas</td><td style="text-align:right">' + t.nVentas + '</td><td style="text-align:right">—</td></tr>' +
        '<tr><td>Clientes distintos atendidos</td><td style="text-align:right">' + clientesActivos + '</td><td style="text-align:right">—</td></tr>' +
      '</tbody></table>' +
      '<div class="rep-bloque"><p class="section-title">Día por día (' + dias.length + ' días con movimiento)</p>' +
      '<table><thead><tr><th>Día</th><th style="text-align:right">Ventas</th><th style="text-align:right">Vendido</th>' +
      '<th style="text-align:right">Cobrado</th><th style="text-align:right">Gastos</th><th style="text-align:right">Neto</th><th></th></tr></thead><tbody>' +
      filasDias +
      '<tr style="background:var(--bg);font-weight:700"><td>TOTAL</td><td style="text-align:right">' + t.nVentas + '</td>' +
      '<td style="text-align:right">' + fmtBs(t.vendido) + '</td>' +
      '<td style="text-align:right;color:var(--green-600)">' + fmtBs(t.cobrado) + '</td>' +
      '<td style="text-align:right">' + fmtBs(t.gastos) + '</td>' +
      '<td style="text-align:right">' + fmtBs(neto) + '</td><td></td></tr>' +
      '</tbody></table></div>';
  }

  document.getElementById('rep-mes-detalle').innerHTML =
    '<div class="rep-head">' +
      '<div><p class="section-title" style="margin-bottom:3px">Cuenta mensual</p>' +
      '<h2 class="rep-fecha">' + titulo + '</h2></div>' +
      '<button class="ghost no-print" style="white-space:nowrap" onclick="imprimirElemento(\'rep-mes-detalle\',\'Cuenta mensual — ' + titulo + '\')">🖨 Imprimir / PDF</button>' +
    '</div>' + cuerpo;
}

// Respaldo real: descarga TODO el historial en un archivo que se abre en Excel.
// completo: agrega la lista de clientes y los botellones en planta (antes de borrar todo).
function descargarRespaldoCSV(completo){
  const filas = [['tipo','fecha_hora','dia','cliente','concepto','cantidad','monto_bs','tasa_bcv','monto_usd','estado']];
  const num = n => (Math.round(Number(n||0)*100)/100).toString().replace('.',',');
  ventas.forEach(v=>filas.push(['Venta', v.fecha, diaDe(v), nombreClienteSeguro(v.clienteId), etiquetaOp(v.operacion),
    v.cantidad, num(v.total), v.tasa||'', num(usdDe(v.total,v)), v.pagada===false?'Crédito':'Contado']));
  pagosCredito.forEach(p=>filas.push(['Pago de crédito', p.fecha, diaDe(p), nombreClienteSeguro(p.clienteId), 'Abono a cuenta',
    '', num(p.monto), p.tasa||'', num(usdDe(p.monto,p)), 'Cobrado']));
  gastos.forEach(g=>filas.push(['Gasto', g.fecha, diaDe(g), '', (g.categoria||'') + (g.descripcion?' — '+g.descripcion:''),
    '', num(g.monto), g.tasa||'', num(usdDe(g.monto,g)), 'Pagado']));
  movInv.forEach(m=>filas.push(['Inventario', m.fecha, diaDe(m), '',
    nombreProducto(m.prod) + ' — ' + etiquetaMov(m.tipo) + (m.nota?' ('+m.nota+')':''),
    (signoMov(m.tipo)>0?'+':'-') + (Number(m.cantidad)||0), '', '', '', signoMov(m.tipo)>0?'Entrada':'Salida']));
  if(completo){
    clientes.forEach(c=>filas.push(['Cliente', c.creado||'', c.creado ? diaDe({fecha:c.creado}) : '', c.nombre,
      [c.telefono, c.tipo, c.formaPago, c.cicloPago].filter(Boolean).join(' — '), '', '', '', '', 'Registrado']));
    encargos.forEach(e=>filas.push(['Botellones en planta', e.fecha, diaDe(e), nombreClienteSeguro(e.clienteId),
      servicioEncargo(e.servicio).label + (e.nota?' ('+e.nota+')':''), e.cantidad, '', '', '', e.listos + ' listos, ' + e.entregados + ' entregados']));
  }
  filas.sort((a,b)=> a[0]==='tipo' ? -1 : (b[0]==='tipo' ? 1 : String(a[1]).localeCompare(String(b[1]))));
  const csv = filas.map(f=>f.map(c=>'"' + String(c==null?'':c).replace(/"/g,'""') + '"').join(';')).join('\n');
  const blob = new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const hora = new Date().toTimeString().slice(0,5).replace(':','');
  a.download = completo ? 'aquacentral_antes_de_borrar_' + hoyISO() + '_' + hora + '.csv' : 'aquacentral_respaldo_' + hoyISO() + '.csv';
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  showToast('Respaldo descargado');
}

// Texto de la nota de tasa: dice si es automática o manual, y avisa si quedó
// vieja (de un día anterior) para que no se venda con un valor desactualizado.
function notaTasaTexto(){
  if(!TASA_BCV) return 'No se pudo obtener la tasa BCV de hoy. Escríbela abajo para no vender a un precio equivocado.';
  const origen = TASA_BCV_ES_MANUAL ? 'ajustada a mano' : 'automática (BCV)';
  const esDeHoy = TASA_BCV_FECHA === hoyISO();
  const vigencia = esDeHoy ? 'hoy' : ('del ' + (TASA_BCV_FECHA || '—') + ' — no es de hoy, revísala');
  return `Tasa ${origen}, ${vigencia}: Bs ${TASA_BCV.toLocaleString('es-VE')} por dólar. Los precios en Bs se calculan con esta tasa.`;
}
