// ---------- Inventario ----------
// Toda entrada y salida queda en movInv con la HORA exacta (ISO completo).
// La bitacora es un calendario: cada dia muestra cuantos movimientos hubo y al
// abrirlo se ve la lista con hora, producto, tipo, cantidad y nota.
let invTab = 'existencias';
let invDiaSel = null, invCalAnio = null, invCalMes = null;

function cambiarTabInventario(tab){ invTab = tab; renderInventarioView(); }
function seleccionarDiaInventario(iso){ invDiaSel = iso; renderInventarioView(); }
function moverMesInventario(delta){
  let m = invCalMes + delta, a = invCalAnio;
  if(m < 0){ m = 11; a--; } else if(m > 11){ m = 0; a++; }
  const hoy = hoyISO();
  if(a > Number(hoy.slice(0,4)) || (a === Number(hoy.slice(0,4)) && m > Number(hoy.slice(5,7))-1)) return;
  invCalAnio = a; invCalMes = m; renderInventarioView();
}
function horaDe(f){
  if(typeof f === 'string' && f.length === 10) return '\u2014';   // registro viejo, sin hora
  try{ return new Date(f).toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'}); }catch(e){ return '\u2014'; }
}

function renderInventarioView(){
  const selMov = document.getElementById('inv-producto');
  if(!selMov) return;
  const conStock = productosConStock();

  // --- selector de producto del formulario (conserva la seleccion) ---
  const prevMov = selMov.value;
  selMov.innerHTML = conStock.map(p=>`<option value="${p.id}">${p.nombre}</option>`).join('');
  if(prevMov && conStock.some(p=>p.id===prevMov)) selMov.value = prevMov;

  // --- filtro de la bitacora ---
  const selFil = document.getElementById('inv-filtro-producto');
  const prevFil = selFil.value || 'todos';
  selFil.innerHTML = '<option value="todos">Todos los productos</option>' +
    productosOrdenados().map(p=>`<option value="${p.id}">${p.nombre}</option>`).join('');
  selFil.value = (prevFil==='todos' || catalogo.some(p=>p.id===prevFil)) ? prevFil : 'todos';

  // --- tabla de existencias ---
  const tbody = document.querySelector('#inv-tabla tbody');
  tbody.innerHTML = conStock.length ? conStock.map(p=>{
    const m = movimientosProducto(p.id);
    const color = m.existencia <= 0 ? 'var(--red-600)' : (m.existencia < 5 ? 'var(--amber-600)' : 'var(--text)');
    return `<tr><td>${p.icono||''} ${p.nombre}</td>
      <td style="text-align:right;color:var(--green-600)">${m.entradas}</td>
      <td style="text-align:right">${m.salidas}</td>
      <td style="text-align:right;font-weight:700;color:${color}">${m.existencia}</td></tr>`;
  }).join('') : '<tr><td colspan="4" class="empty">Ning\u00fan producto lleva control de stock todav\u00eda</td></tr>';

  // --- pestanas ---
  const tE = document.getElementById('inv-tab-existencias'), tB = document.getElementById('inv-tab-bitacora');
  tE.className = 'tab-btn' + (invTab==='existencias' ? ' active' : '');
  tB.className = 'tab-btn' + (invTab==='bitacora' ? ' active' : '');
  document.getElementById('inv-panel-existencias').style.display = invTab==='existencias' ? 'block' : 'none';
  document.getElementById('inv-panel-bitacora').style.display = invTab==='bitacora' ? 'block' : 'none';
  if(invTab !== 'bitacora') return;

  const hoy = hoyISO();
  if(!invDiaSel) invDiaSel = hoy;
  if(invCalAnio === null){ invCalAnio = Number(hoy.slice(0,4)); invCalMes = Number(hoy.slice(5,7))-1; }

  const filtro = selFil.value;
  const movs = movInv.filter(m=>filtro==='todos' || m.prod===filtro);
  const porDia = {};
  movs.forEach(m=>{
    const iso = diaDe(m); if(!iso) return;
    porDia[iso] = (porDia[iso]||0) + 1;
  });

  // --- calendario ---
  const anioHoy = Number(hoy.slice(0,4)), mesHoy = Number(hoy.slice(5,7))-1;
  const primerDow = new Date(invCalAnio, invCalMes, 1).getDay();
  const nDias = new Date(invCalAnio, invCalMes+1, 0).getDate();
  let celdas = '', totalMes = 0;
  for(let i=0;i<primerDow;i++) celdas += '<div class="cal-vacio"></div>';
  for(let d=1; d<=nDias; d++){
    const iso = isoDe(invCalAnio, invCalMes, d);
    const n = porDia[iso] || 0;
    totalMes += n;
    const futuro = iso > hoy;
    celdas += '<button class="cal-dia' + (iso===invDiaSel?' sel':'') + (iso===hoy?' hoy':'') +
      (futuro?' futuro':'') + '"' + (futuro?' disabled':'') +
      ' onclick="seleccionarDiaInventario(\'' + iso + '\')" title="' + fechaLarga(iso) + '">' +
      '<span class="n">' + d + '</span><span class="m">' + (n ? n : '') + '</span></button>';
  }
  const sigBloqueado = (invCalAnio > anioHoy) || (invCalAnio === anioHoy && invCalMes >= mesHoy);
  document.getElementById('inv-calendario').innerHTML =
    '<div class="cal-nav">' +
      '<button class="icon-btn" onclick="moverMesInventario(-1)">\u2039</button>' +
      '<div class="cal-titulo">' + MESES[invCalMes] + ' ' + invCalAnio + '</div>' +
      '<button class="icon-btn" onclick="moverMesInventario(1)"' + (sigBloqueado?' disabled style="opacity:.35"':'') + '>\u203a</button>' +
    '</div>' +
    '<div class="cal-grid cal-head">' + DIAS_SEM.map(d=>'<div>'+d+'</div>').join('') + '</div>' +
    '<div class="cal-grid">' + celdas + '</div>' +
    '<p class="cal-pie">La cifra bajo cada d\u00eda es la cantidad de <strong>movimientos</strong> registrados.<br>' +
      MESES[invCalMes] + ': <strong>' + totalMes + ' movimiento(s)</strong></p>';

  // --- detalle del dia ---
  const delDia = movs.filter(m=>diaDe(m)===invDiaSel)
    .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  let entra=0, sale=0;
  delDia.forEach(m=>{ const c=Number(m.cantidad)||0; if(signoMov(m.tipo)>0) entra+=c; else sale+=c; });

  let cuerpo;
  if(!delDia.length){
    cuerpo = '<div class="empty">No hubo movimientos de inventario este d\u00eda.</div>';
  }else{
    const filas = delDia.map(m=>{
      const signo = signoMov(m.tipo);
      const badge = signo>0 ? 'green' : (m.tipo==='merma' ? 'red' : 'amber');
      return '<tr>' +
        '<td>' + horaDe(m.fecha) + (m.migrado?' <span class="badge gray">sin hora</span>':'') + '</td>' +
        '<td>' + nombreProducto(m.prod) + '</td>' +
        '<td><span class="badge ' + badge + '">' + etiquetaMov(m.tipo) + '</span></td>' +
        '<td style="text-align:right;font-weight:600;color:' + (signo>0?'var(--green-600)':'var(--red-600)') + '">' +
          (signo>0?'+':'\u2212') + (Number(m.cantidad)||0) + '</td>' +
        '<td style="font-size:11.5px;color:var(--text-2)">' + (m.nota||'') + '</td>' +
      '</tr>';
    }).join('');
    cuerpo =
      '<div class="grid grid-3" style="margin-bottom:14px">' +
        '<div class="mini-stat" style="background:var(--green-50)"><div class="v" style="color:var(--green-600)">+' + entra + '</div><div class="l" style="color:var(--green-600)">Entr\u00f3 al inventario</div></div>' +
        '<div class="mini-stat" style="background:var(--red-50)"><div class="v" style="color:var(--red-600)">\u2212' + sale + '</div><div class="l" style="color:var(--red-600)">Sali\u00f3 del inventario</div></div>' +
        '<div class="mini-stat"><div class="v">' + delDia.length + '</div><div class="l">Movimientos</div></div>' +
      '</div>' +
      '<table><thead><tr><th>Hora</th><th>Producto</th><th>Movimiento</th><th style="text-align:right">Cantidad</th><th>Nota</th></tr></thead><tbody>' +
      filas + '</tbody></table>';
  }
  document.getElementById('inv-dia-detalle').innerHTML =
    '<div class="rep-head">' +
      '<div><p class="section-title" style="margin-bottom:3px">Movimientos de inventario</p>' +
      '<h2 class="rep-fecha">' + fechaLarga(invDiaSel) + '</h2></div>' +
      '<button class="ghost no-print" style="white-space:nowrap" onclick="imprimirElemento(\'inv-dia-detalle\',\'Inventario \u2014 ' + fechaLarga(invDiaSel) + '\')">\ud83d\udda8 Imprimir / PDF</button>' +
    '</div>' + cuerpo;
}

async function registrarMovimientoInventario(){
  const prod = document.getElementById('inv-producto').value;
  const tipo = document.getElementById('inv-tipo').value;
  const cantidad = Number(document.getElementById('inv-cantidad').value)||0;
  const nota = document.getElementById('inv-nota').value.trim();
  if(!prod){ showToast('Elige un producto'); return; }
  if(cantidad <= 0){ showToast('Indica una cantidad mayor que cero'); return; }
  if(signoMov(tipo) < 0){
    const disp = existencia(prod);
    if(cantidad > disp && !confirm('Solo hay ' + disp + ' en existencia. La cantidad quedar\u00e1 en ' + (disp-cantidad) + '. \u00bfContinuar?')) return;
  }
  const r = await agregarRegistros(tk('mov_inventario'), {
    id:uid(), prod, tipo, cantidad, nota, origen:'inventario', fecha:new Date().toISOString()
  });
  if(!r) return;
  movInv = r;
  document.getElementById('inv-nota').value = '';
  showToast('Movimiento registrado a las ' + new Date().toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'}));
  renderAll();
}

// Bitacora completa a Excel
function descargarInventarioCSV(){
  const filas = [['fecha_hora','dia','hora','producto','movimiento','signo','cantidad','origen','nota']];
  [...movInv].sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha))).forEach(m=>{
    filas.push([m.fecha, diaDe(m), horaDe(m.fecha), nombreProducto(m.prod), etiquetaMov(m.tipo),
      signoMov(m.tipo)>0?'+':'-', Number(m.cantidad)||0, m.origen||(m.migrado?'migrado':''), m.nota||'']);
  });
  const csv = filas.map(f=>f.map(c=>'"' + String(c==null?'':c).replace(/"/g,'""') + '"').join(';')).join('\n');
  const blob = new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'aquacentral_inventario_' + hoyISO() + '.csv';
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  showToast('Bit\u00e1cora descargada');
}

