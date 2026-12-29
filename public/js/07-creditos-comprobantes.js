// ---------- Créditos (cuentas por cobrar) ----------
// Los cargos de un cliente a crédito se van sumando (ventas con pagada:false).
// Los pagos se descuentan del saldo total en orden FIFO (más antiguo primero)
// solo para estimar la fecha de vencimiento; el saldo en sí es una simple resta.
// Un cliente "tiene cuenta a crédito" si fue marcado como tal al crearlo/editarlo,
// O si tiene al menos una venta a crédito registrada desde el Punto de Venta
// (los botones "a crédito" del POS permiten esto para CUALQUIER cliente, no
// solo los pre-marcados). Así, un cliente ocasional que quede debiendo también
// aparece aquí, y desaparece solo cuando ya no debe nada (historial limpio).
function clienteConCuentaCredito(clienteId){
  const c = clientes.find(c=>c.id===clienteId);
  if(!c) return false;
  if(c.formaPago==='credito') return true;
  return ventas.some(v=>v.clienteId===clienteId && v.pagada===false);
}
function estadoCreditoCliente(clienteId){
  const cliente = clientes.find(c=>c.id===clienteId);
  const cargos = ventas.filter(v=>v.clienteId===clienteId && v.pagada===false);
  const totalDebe = cargos.reduce((s,v)=>s+v.total,0);
  const totalPagado = pagosCredito.filter(p=>p.clienteId===clienteId).reduce((s,p)=>s+p.monto,0);
  const saldo = Math.max(totalDebe - totalPagado, 0);
  let vencimiento = null;
  if(saldo > 0 && cliente){
    const ordenados = [...cargos].sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
    let disponible = totalPagado;
    const dias = cliente.cicloPago==='mensual' ? 30 : 15;
    for(const v of ordenados){
      if(disponible >= v.total){ disponible -= v.total; continue; }
      vencimiento = new Date(new Date(v.fecha).getTime() + dias*86400000);
      break;
    }
  }
  const vencido = vencimiento ? (vencimiento.getTime() < Date.now()) : false;
  return { saldo, vencimiento, vencido };
}
async function registrarPagoCredito(){
  const clienteId = document.getElementById('cred-cliente').value;
  const monto = Number(document.getElementById('cred-monto').value)||0;
  if(!clienteId){ showToast('Selecciona un cliente a crédito'); return; }
  if(!monto){ showToast('Indica un monto'); return; }
  const r = await agregarRegistros(tk('pagos_credito'), {id:uid(), clienteId, monto, fecha:new Date().toISOString(), tasa: TASA_BCV});
  if(!r) return;
  pagosCredito = r;
  document.getElementById('cred-monto').value='';
  showToast('Pago registrado');
  renderAll();
}
function mostrarComprobanteCredito(clienteId){
  const c = clientes.find(c=>c.id===clienteId);
  if(!c) return;
  const cargos = ventas.filter(v=>v.clienteId===clienteId && v.pagada===false).sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
  const pagos = pagosCredito.filter(p=>p.clienteId===clienteId).sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
  const est = estadoCreditoCliente(clienteId);
  const nombreNegocio = NOMBRE_NEGOCIO || 'Tu negocio';
  const filasCargos = cargos.map(v=>{
    const f = new Date(v.fecha);
    return `<tr><td style="padding:5px 0">${f.toLocaleDateString('es-VE')}</td><td style="padding:5px 0">${f.toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'})}</td><td style="padding:5px 0">${etiquetaOp(v.operacion)} × ${v.cantidad}</td><td style="padding:5px 0;text-align:right">${fmtBs(v.total)}</td></tr>`;
  }).join('');
  const filasPagos = pagos.map(p=>{
    const f = new Date(p.fecha);
    return `<tr style="color:#1E9E6B"><td style="padding:5px 0">${f.toLocaleDateString('es-VE')}</td><td style="padding:5px 0">${f.toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'})}</td><td style="padding:5px 0">Pago recibido</td><td style="padding:5px 0;text-align:right">-${fmtBs(p.monto)}</td></tr>`;
  }).join('');
  document.getElementById('comprobante-contenido').innerHTML = `
    <div style="text-align:center;margin-bottom:16px">
      <div style="font-weight:700;font-size:16px;color:#12283D">${nombreNegocio}</div>
      <div style="font-size:12px;color:#64748b">Comprobante de cuenta a crédito</div>
    </div>
    <div style="font-size:13px;margin-bottom:3px;color:#12283D"><strong>Cliente:</strong> ${c.nombre}</div>
    ${c.telefono?`<div style="font-size:13px;margin-bottom:3px;color:#12283D"><strong>Teléfono:</strong> ${c.telefono}</div>`:''}
    <div style="font-size:11.5px;color:#94a3b8;margin-bottom:14px">Emitido: ${new Date().toLocaleString('es-VE')}</div>
    <table style="width:100%;border-collapse:collapse;font-size:12.5px;color:#12283D">
      <thead><tr style="border-bottom:1px solid #e2e8f0"><th style="text-align:left;padding:0 0 6px;font-weight:600">Fecha</th><th style="text-align:left;padding:0 0 6px;font-weight:600">Hora</th><th style="text-align:left;padding:0 0 6px;font-weight:600">Producto</th><th style="text-align:right;padding:0 0 6px;font-weight:600">Monto</th></tr></thead>
      <tbody>${filasCargos || '<tr><td colspan="4" style="padding:10px 0;color:#94a3b8;text-align:center">Sin cargos pendientes</td></tr>'}${filasPagos}</tbody>
    </table>
    <div style="display:flex;justify-content:space-between;align-items:center;border-top:2px solid #12283D;padding-top:10px;margin-top:10px">
      <span style="font-weight:600;font-size:13px;color:#12283D">Saldo pendiente</span>
      <span style="font-weight:700;font-size:18px;color:#12283D">${fmtBs(est.saldo)}${fmtUsd(est.saldo)}</span>
    </div>
    ${est.vencimiento ? `<div style="font-size:12px;color:${est.vencido?'#C43D3D':'#5B7285'};margin-top:6px;text-align:right">${c.cicloPago==='mensual'?'Ciclo mensual':'Ciclo quincenal'} — ${est.vencido?'Vencido desde el':'Vence el'} ${est.vencimiento.toLocaleDateString('es-VE')}</div>` : ''}
  `;
  openModal('modal-comprobante');
}
function imprimirComprobante(){ imprimirElemento('comprobante-contenido','Comprobante de cuenta'); }
// Clona el bloque a imprimir en un contenedor aparte: así se imprime solo eso,
// sin la barra lateral ni los botones, y sirve igual para guardar como PDF.
function imprimirElemento(id, titulo){
  const src = document.getElementById(id);
  if(!src){ showToast('No hay nada que imprimir'); return; }
  const previo = document.getElementById('zona-impresion');
  if(previo) previo.remove();
  const cont = document.createElement('div');
  cont.id = 'zona-impresion';
  cont.innerHTML =
    '<div class="print-head"><strong>' + (NOMBRE_NEGOCIO || 'AquaCentral') + '</strong>' +
    '<span>' + (titulo||'') + '</span>' +
    '<span>Impreso: ' + new Date().toLocaleString('es-VE') + '</span></div>' + src.innerHTML;
  document.body.appendChild(cont);
  window.print();
  setTimeout(function(){ cont.remove(); }, 500);
}

// Anular un cargo a crédito registrado por error. Solo el administrador puede
// hacerlo (requiereAdmin pide el PIN si aún no está desbloqueado). A propósito
// esto BORRA la venta en vez de registrar un pago — así no se genera un "pago
// fantasma" que no corresponde a dinero real que entró a caja.
function pedirEliminarCargoCredito(ventaId){
  requiereAdmin(()=>eliminarCargoCredito(ventaId));
}
async function eliminarCargoCredito(ventaId){
  const v = ventas.find(v=>v.id===ventaId);
  if(!v){ showToast('No se encontró ese cargo'); return; }
  if(!confirm(`¿Anular este cargo de ${fmtBs(v.total)}? Esto no se puede deshacer y no cuenta como pago.`)) return;
  const r = await eliminarRegistro(tk('ventas'), ventaId);
  if(!r) return;
  ventas = r;
  showToast('Cargo anulado');
  renderAll();
}

