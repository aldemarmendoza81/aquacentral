// ---------- Render general ----------
function renderAll(){
  renderDashboard();
  renderPosTiles();
  renderClientesList();
  renderClienteDetalle();
  renderCreditosView();
  renderEncargosView();
  renderInventarioView();
  renderGastosView();
  renderReportesView();
  renderAdminView();
  renderAdminStatus();
}

function renderDashboard(){
  document.getElementById('fecha-hoy').textContent = new Date().toLocaleDateString('es-VE',{weekday:'long', day:'numeric', month:'long'});
  const hoy = ventasDeHoy();
  const totalHoy = hoy.reduce((s,v)=>s+v.total,0);
  const recargas = hoy.filter(v=>v.operacion==='recarga').reduce((s,v)=>s+v.cantidad,0);
  const hieloVendido = hoy.filter(v=>v.operacion==='hielo').reduce((s,v)=>s+v.cantidad,0);
  const desinfecciones = hoy.filter(v=>v.operacion==='desinfeccion').reduce((s,v)=>s+v.cantidad,0);
  const porCobrar = clientes.reduce((s,c)=>s+estadoCreditoCliente(c.id).saldo,0);
  const gHoy = gastosDeHoy().reduce((s,g)=>s+g.monto,0);

  // Envases vendidos hoy: cuenta TODOS los productos de categoria botellon o
  // pote, no solo el id historico 'botellon_nuevo'.
  const idsEnvase = new Set(catalogo.filter(p=>p.cat==='botellon'||p.cat==='pote').map(p=>p.id));
  idsEnvase.add('botellon_nuevo');
  const botellonesHoy = hoy.filter(v=>idsEnvase.has(v.operacion)).reduce((s,v)=>s+v.cantidad,0);
  const cajaHoy = cobrosDeHoy();
  document.getElementById('dash-stats').innerHTML = `
    <div class="card"><p class="stat-label">Ingresos hoy</p><p class="stat-value accent">${fmtBs(totalHoy)}${fmtUsd(totalHoy)}</p></div>
    <div class="card"><p class="stat-label">Caja hoy (cobrado)</p><p class="stat-value" style="color:var(--green-600)">${fmtBs(cajaHoy)}${fmtUsd(cajaHoy)}</p></div>
    <div class="card"><p class="stat-label">Botellones nuevos</p><p class="stat-value">${botellonesHoy}</p></div>
    <div class="card"><p class="stat-label">Recargas hoy</p><p class="stat-value">${recargas}</p></div>
    <div class="card"><p class="stat-label">Desinfecciones hoy</p><p class="stat-value">${desinfecciones}</p></div>
    <div class="card"><p class="stat-label">Hielo vendido</p><p class="stat-value">${hieloVendido} bolsas</p></div>
    <div class="card"><p class="stat-label">Gastos hoy</p><p class="stat-value">${fmtBs(gHoy)}${fmtUsd(gHoy)}</p></div>
    <div class="card"><p class="stat-label">Por cobrar (crédito)</p><p class="stat-value" style="color:var(--amber-600)">${fmtBs(porCobrar)}${fmtUsd(porCobrar)}</p></div>`;

  const tbody = document.querySelector('#dash-ventas tbody');
  const ultimas = [...ventas].sort((a,b)=>new Date(b.fecha)-new Date(a.fecha)).slice(0,6);
  tbody.innerHTML = ultimas.length ? ultimas.map(v=>`
    <tr><td>${nombreCliente(v.clienteId)}</td><td><span class="badge blue">${etiquetaOp(v.operacion)}</span></td><td style="text-align:right">${fmtBs(v.total)}</td></tr>
  `).join('') : '';
  if(!ultimas.length) tbody.innerHTML = `<tr><td colspan="3" class="empty">Aún no hay ventas registradas</td></tr>`;

  const totEnc = totalesEncargos();
  document.getElementById('dash-por-procesar').textContent = totEnc.porProcesar;
  document.getElementById('dash-por-entregar').textContent = totEnc.porEntregar;

  // Existencias: se listan todos los productos con stock, no solo dos fijos.
  const cajaStock = document.getElementById('dash-existencias');
  if(cajaStock){
    const conStock = productosConStock();
    cajaStock.innerHTML = conStock.length ? conStock.map(p=>{
      const e = existencia(p.id);
      const col = e <= 0 ? 'var(--red-600)' : (e < 5 ? 'var(--amber-600)' : 'var(--text)');
      return '<div class="mini-stat"><div class="v" style="color:' + col + '">' + e + '</div><div class="l">' + p.nombre + '</div></div>';
    }).join('') : '<div class="empty">Sin productos con stock</div>';
  }
}

function etiquetaOp(op){
  const p = producto(op);
  if(p) return p.nombre;
  return {botellon_nuevo:'Botellón nuevo', recarga:'Recarga', hielo:'Hielo', desinfeccion:'Desinfección'}[op] || op;
}
function nombreCliente(id){
  const c = clientes.find(c=>c.id===id);
  return c ? c.nombre : 'Cliente de mostrador';
}

