// ---------- Clientes ----------
function renderClientesList(){
  const q = (document.getElementById('cliente-buscar')?.value||'').toLowerCase();
  const list = clientes.filter(c=>c.nombre.toLowerCase().includes(q));
  const cont = document.getElementById('clientes-list');
  if(!list.length){ cont.innerHTML = '<div class="empty">Sin clientes registrados</div>'; return; }
  cont.innerHTML = list.map(c=>{
    const r = resumenEncargosCliente(c.id);
    const badge = r.porProcesar>0 ? 'amber' : (r.enPlanta>0 ? 'blue' : 'gray');
    const credito = clienteConCuentaCredito(c.id) ? estadoCreditoCliente(c.id) : null;
    const badgeCredito = credito && credito.saldo>0 ? `<span class="badge ${credito.vencido?'red':'amber'}" style="margin-right:6px">${credito.vencido?'Vencido':'Debe'} ${fmtBs(credito.saldo)}</span>` : '';
    return `<div onclick="seleccionarCliente('${c.id}')" style="display:flex;justify-content:space-between;align-items:center;padding:12px 8px;border-bottom:1px solid var(--border);cursor:pointer;${clienteSeleccionado===c.id?'background:var(--blue-50);border-radius:8px':''}">
      <div><div style="font-weight:600;font-size:13.5px">${c.nombre}</div><div style="font-size:11.5px;color:var(--text-2);text-transform:capitalize">${c.tipo}</div></div>
      <div style="display:flex;align-items:center">${badgeCredito}<span class="badge ${badge}">${r.enPlanta} en planta</span></div>
    </div>`;
  }).join('');
}
function seleccionarCliente(id){ clienteSeleccionado=id; renderClientesList(); renderClienteDetalle(); }
function renderClienteDetalle(){
  const cont = document.getElementById('cliente-detalle');
  if(!clienteSeleccionado){ cont.innerHTML='<div class="empty">Selecciona un cliente para ver su ficha</div>'; return; }
  const c = clientes.find(c=>c.id===clienteSeleccionado);
  if(!c){ cont.innerHTML='<div class="empty">Cliente no encontrado</div>'; return; }
  const r = resumenEncargosCliente(c.id);
  const historial = ventas.filter(v=>v.clienteId===c.id).sort((a,b)=>new Date(b.fecha)-new Date(a.fecha)).slice(0,8);
  const credito = clienteConCuentaCredito(c.id) ? estadoCreditoCliente(c.id) : null;
  cont.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:40px;height:40px;border-radius:50%;background:var(--blue-50);color:var(--blue-700);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px">${c.nombre.slice(0,2).toUpperCase()}</div>
        <div><div style="font-weight:600;font-size:14.5px">${c.nombre}</div><div style="font-size:12px;color:var(--text-2)">${c.telefono||'Sin teléfono'}</div></div>
      </div>
      <button class="icon-btn" onclick="abrirModalEditarCliente('${c.id}')" title="Editar cliente">✎</button>
    </div>
    ${credito ? `
    <div style="border-radius:10px;padding:14px;margin-bottom:16px;background:${credito.vencido?'var(--red-50)':'var(--blue-50)'}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-size:11px;color:var(--text-2)">Saldo a crédito · ${c.cicloPago==='mensual'?'mensual':'quincenal'}</div>
          <div style="font-size:19px;font-weight:700;color:${credito.vencido?'var(--red-600)':'var(--blue-700)'}">${fmtBs(credito.saldo)}${fmtUsd(credito.saldo)}</div>
          ${credito.vencimiento ? `<div style="font-size:11px;color:var(--text-2);margin-top:4px">${credito.vencido?'Vencido desde el':'Vence el'} ${credito.vencimiento.toLocaleDateString('es-VE')}</div>` : ''}
        </div>
        ${credito.vencido ? '<span class="badge red">Vencido</span>' : (credito.saldo>0 ? '<span class="badge amber">Pendiente</span>' : '<span class="badge green">Al día</span>')}
      </div>
      <button class="ghost" style="width:100%;margin-top:10px;font-size:12.5px" onclick="mostrarComprobanteCredito('${c.id}')">Generar comprobante</button>
    </div>` : ''}
    <div class="grid grid-3" style="margin-bottom:16px">
      <div class="mini-stat" style="background:var(--amber-50)"><div class="v" style="color:var(--amber-600)">${r.porProcesar}</div><div class="l" style="color:var(--amber-600)">Por procesar</div></div>
      <div class="mini-stat" style="background:var(--blue-50)"><div class="v" style="color:var(--blue-700)">${r.porEntregar}</div><div class="l" style="color:var(--blue-700)">Listos</div></div>
      <div class="mini-stat"><div class="v">${r.entregados}</div><div class="l">Entregados</div></div>
    </div>
    <p class="section-title">Historial de compras</p>
    <table><tbody>${historial.length?historial.map(v=>`<tr><td>${etiquetaOp(v.operacion)} · ${v.cantidad}${v.pagada===false?` <span class="badge amber" style="margin-left:4px">Crédito</span> <a href="javascript:void(0)" onclick="pedirEliminarCargoCredito('${v.id}')" title="Anular este cargo (pide clave de administrador)" style="color:var(--red-600);margin-left:6px;font-size:11px;text-decoration:none">Anular</a>`:''}</td><td style="text-align:right;color:var(--text-2)">${new Date(v.fecha).toLocaleDateString('es-VE')}</td></tr>`).join(''):'<tr><td class="empty">Sin compras registradas</td></tr>'}</tbody></table>`;
}
function toggleCicloPagoField(){
  const val = document.getElementById('nc-forma-pago').value;
  document.getElementById('nc-ciclo-wrap').style.display = val==='credito' ? 'block' : 'none';
}
function abrirModalNuevoCliente(){
  clienteEditando = null;
  document.getElementById('modal-cliente-titulo').textContent = 'Nuevo cliente';
  document.getElementById('modal-cliente-btn').textContent = 'Crear';
  document.getElementById('nc-nombre').value = '';
  document.getElementById('nc-telefono').value = '';
  document.getElementById('nc-tipo').value = 'residencial';
  document.getElementById('nc-forma-pago').value = 'contado';
  document.getElementById('nc-ciclo-pago').value = 'quincenal';
  toggleCicloPagoField();
  openModal('modal-cliente');
}
function abrirModalEditarCliente(id){
  const c = clientes.find(c=>c.id===id);
  if(!c) return;
  clienteEditando = id;
  document.getElementById('modal-cliente-titulo').textContent = 'Editar cliente';
  document.getElementById('modal-cliente-btn').textContent = 'Guardar cambios';
  document.getElementById('nc-nombre').value = c.nombre;
  document.getElementById('nc-telefono').value = c.telefono||'';
  document.getElementById('nc-tipo').value = c.tipo||'residencial';
  document.getElementById('nc-forma-pago').value = c.formaPago||'contado';
  document.getElementById('nc-ciclo-pago').value = c.cicloPago||'quincenal';
  toggleCicloPagoField();
  openModal('modal-cliente');
}
async function guardarCliente(){
  const nombre = document.getElementById('nc-nombre').value.trim();
  if(!nombre){ showToast('Escribe un nombre'); return; }
  const formaPago = document.getElementById('nc-forma-pago').value;
  const datos = {
    nombre,
    telefono: document.getElementById('nc-telefono').value.trim(),
    tipo: document.getElementById('nc-tipo').value,
    formaPago,
    cicloPago: formaPago==='credito' ? document.getElementById('nc-ciclo-pago').value : null
  };
  const r = clienteEditando
    ? await actualizarRegistro(tk('clientes'), clienteEditando, datos)
    : await agregarRegistros(tk('clientes'), {id:uid(), ...datos, creado:hoyISO()});
  if(!r) return;
  clientes = r;
  document.getElementById('nc-nombre').value=''; document.getElementById('nc-telefono').value='';
  closeModal('modal-cliente');
  showToast(clienteEditando ? 'Cliente actualizado' : 'Cliente creado');
  clienteEditando = null;
  renderAll();
}

