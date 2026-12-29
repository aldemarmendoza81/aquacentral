// ---------- Botellones en planta (encargos) ----------
function renderEncargosView(){
  const t = totalesEncargos();
  const stats = document.getElementById('encargos-stats');
  if(stats) stats.innerHTML = `
    <div class="card"><p class="stat-label">Por llenar o desinfectar</p><p class="stat-value" style="color:var(--amber-600)">${t.porProcesar}</p></div>
    <div class="card"><p class="stat-label">Listos por entregar</p><p class="stat-value accent">${t.porEntregar}</p></div>
    <div class="card"><p class="stat-label">Clientes con botellones aquí</p><p class="stat-value">${t.clientes}</p></div>`;

  const sel = document.getElementById('enc-cliente');
  if(sel){
    const prev = sel.value;
    sel.innerHTML = clientes.map(c=>`<option value="${c.id}">${c.nombre}${c.formaPago==='credito'?' (crédito)':''}</option>`).join('');
    if(prev) sel.value = prev;
  }
  actualizarNotaPrecioEncargo();

  const cont = document.getElementById('encargos-lista');
  if(!cont) return;
  const abiertos = encargos.filter(encargoAbierto).sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
  if(!abiertos.length){ cont.innerHTML = '<div class="empty">No hay botellones de clientes en la planta</div>'; return; }
  cont.innerHTML = abiertos.map(e=>{
    const pp = porProcesarEncargo(e), pe = porEntregarEncargo(e);
    const serv = servicioEncargo(e.servicio);
    const cred = clienteEsCredito(e.clienteId);
    const fecha = new Date(e.fecha).toLocaleDateString('es-VE',{day:'numeric', month:'short'});
    const dias = Math.floor((Date.now()-new Date(e.fecha).getTime())/86400000);
    const alerta = dias>=3 ? `<span class="badge red" style="margin-left:6px">${dias} días aquí</span>` : '';
    return `<div style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:10px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
        <div>
          <div style="font-weight:600;font-size:13.5px">${nombreCliente(e.clienteId)}${alerta}</div>
          <div style="font-size:11.5px;color:var(--text-2)">${serv.label} · recibidos el ${fecha}</div>
          ${e.nota?`<div style="font-size:11px;color:var(--text-3);margin-top:2px">${e.nota}</div>`:''}
        </div>
        <span class="badge ${pp>0?'amber':'blue'}">${pp>0 ? pp+' por procesar' : pe+' listos'}</span>
      </div>
      <div class="grid grid-3" style="gap:8px;margin-bottom:10px">
        <div class="mini-stat"><div class="v">${e.cantidad}</div><div class="l">Recibidos</div></div>
        <div class="mini-stat"><div class="v">${e.listos}</div><div class="l">Listos</div></div>
        <div class="mini-stat"><div class="v">${e.entregados}</div><div class="l">Entregados</div></div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <input type="number" id="enc-n-${e.id}" min="1" value="${pe>0?pe:pp}" style="width:72px">
        <button class="ghost" style="flex:1;font-size:12px" onclick="marcarListosEncargo('${e.id}')" ${pp>0?'':'disabled'}>Marcar listos</button>
        <button class="primary" style="flex:1;font-size:12px" onclick="entregarEncargo('${e.id}')" ${pe>0?'':'disabled'}>Entregar y cobrar</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
        <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-2)">
          <input type="checkbox" id="enc-cred-${e.id}" ${cred?'checked':''}> Cargar a su cuenta (crédito)
        </label>
        <a href="javascript:void(0)" onclick="anularEncargo('${e.id}')" style="font-size:11px;color:var(--red-600);text-decoration:none">Anular</a>
      </div>
    </div>`;
  }).join('');
}
function actualizarNotaPrecioEncargo(){
  const nota = document.getElementById('enc-precio-nota');
  if(!nota) return;
  const serv = document.getElementById('enc-servicio');
  const cant = Number((document.getElementById('enc-cantidad')||{}).value)||0;
  if(!serv) return;
  const totalBs = cant * precioBsEncargo(serv.value);
  nota.innerHTML = TASA_BCV
    ? `Si se entregan los ${cant}, se cobrarán ${fmtBs(totalBs)}${fmtUsd(totalBs)}`
    : 'Esperando la tasa del día para calcular el monto.';
}
async function recibirEncargo(){
  const clienteId = (document.getElementById('enc-cliente')||{}).value;
  const servicio = (document.getElementById('enc-servicio')||{}).value;
  const cantidad = Number((document.getElementById('enc-cantidad')||{}).value)||0;
  const nota = ((document.getElementById('enc-nota')||{}).value||'').trim();
  if(!clienteId){ showToast('Registra primero al cliente que trae los botellones'); return; }
  if(cantidad<1){ showToast('Indica cuántos botellones dejó'); return; }
  const r = await agregarRegistros(tk('encargos'), {id:uid(), clienteId, servicio, cantidad, listos:0, entregados:0, fecha:new Date().toISOString(), nota});
  if(!r) return;
  encargos = r;
  document.getElementById('enc-cantidad').value = 1;
  document.getElementById('enc-nota').value = '';
  showToast(`${cantidad} botellones recibidos de ${nombreCliente(clienteId)}`);
  renderAll();
}
async function marcarListosEncargo(id){
  const e = encargos.find(x=>x.id===id); if(!e) return;
  const max = porProcesarEncargo(e);
  const n = Number((document.getElementById('enc-n-'+id)||{}).value)||0;
  if(n<1 || n>max){ showToast(`Puedes marcar entre 1 y ${max} botellones`); return; }
  // Se revalida contra la copia del servidor: otro dispositivo pudo haber
  // marcado parte de estos mismos botellones mientras tanto.
  let rechazo = null;
  const r = await mutarColeccion(tk('encargos'), arr => {
    const x = arr.find(y=>y.id===id);
    if(!x){ rechazo = 'Ese registro ya no existe'; return false; }
    if(n > porProcesarEncargo(x)){ rechazo = `Otro dispositivo ya procesó parte: solo quedan ${porProcesarEncargo(x)} por marcar`; return false; }
    x.listos += n;
  });
  if(!r) return;
  encargos = r;
  if(rechazo){ renderAll(); showToast(rechazo); return; }
  showToast(`${n} botellones listos para entregar`);
  renderAll();
}
async function entregarEncargo(id){
  if(!TASA_BCV){ showToast('Esperando la tasa del día, intenta de nuevo en unos segundos'); return; }
  const e = encargos.find(x=>x.id===id); if(!e) return;
  const max = porEntregarEncargo(e);
  const n = Number((document.getElementById('enc-n-'+id)||{}).value)||0;
  if(n<1 || n>max){ showToast(`Solo puedes entregar hasta ${max} botellones ya listos`); return; }
  const esCredito = !!(document.getElementById('enc-cred-'+id)||{}).checked;
  const ahora = new Date().toISOString();
  // Primero se descuenta del encargo contra la copia del servidor. Si otro
  // dispositivo ya entregó esos botellones, no se registra ninguna venta.
  let rechazo = null;
  const re = await mutarColeccion(tk('encargos'), arr => {
    const x = arr.find(y=>y.id===id);
    if(!x){ rechazo = 'Ese registro ya no existe'; return false; }
    if(n > porEntregarEncargo(x)){ rechazo = `Otro dispositivo ya entregó parte: solo quedan ${porEntregarEncargo(x)} listos`; return false; }
    x.entregados += n;
  });
  if(!re) return;
  encargos = re;
  if(rechazo){ renderAll(); showToast(rechazo); return; }
  const nuevasVentas = servicioEncargo(e.servicio).ops.map(op=>({
    id:uid(), clienteId:e.clienteId, fecha:ahora, operador:'Empleado', operacion:op,
    cantidad:n, total:n*(PRECIOS[op]||0)*TASA_BCV, pagada:!esCredito, tasa:TASA_BCV, encargoId:e.id
  }));
  const rv = await agregarRegistros(tk('ventas'), ...nuevasVentas);
  if(rv) ventas = rv;
  else showToast('Los botellones se descontaron pero la venta no se pudo guardar. Regístrala en el punto de venta.');
  showToast(esCredito ? `${n} botellones entregados y cargados a su cuenta` : `${n} botellones entregados y cobrados`);
  renderAll();
}
async function anularEncargo(id){
  const e = encargos.find(x=>x.id===id); if(!e) return;
  if(!confirm(`¿Anular el registro de ${e.cantidad} botellones de ${nombreCliente(e.clienteId)}? Las ventas ya registradas no se borran.`)) return;
  const r = await eliminarRegistro(tk('encargos'), id);
  if(!r) return;
  encargos = r;
  showToast('Registro anulado');
  renderAll();
}

