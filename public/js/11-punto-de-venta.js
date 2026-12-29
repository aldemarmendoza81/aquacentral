// ---------- Punto de venta ----------
// El punto de venta corre en telefono: en vez de duplicar cada producto en dos
// bloques (contado / credito) se usa un interruptor arriba, un buscador y
// filtros por categoria. Con 15 productos duplicarlos daria 30 fichas.
let posCategoria = 'todas';
function cambiarModoCobro(esCredito){
  posEsCredito = !!esCredito;
  posOperacion = null;
  const wrap = document.getElementById('pos-form-wrap');
  if(wrap) wrap.style.display = 'none';
  renderPosTiles();
}
function filtrarPosCategoria(cat){ posCategoria = cat; renderPosTiles(); }
function renderPosTiles(){
  const cont = document.getElementById('pos-tiles');
  if(!cont) return;
  renderAvisoTasa();
  const segC = document.getElementById('pos-seg-contado'), segK = document.getElementById('pos-seg-credito');
  if(segC) segC.className = posEsCredito ? '' : 'on';
  if(segK) segK.className = posEsCredito ? 'on credito' : '';

  const lista = productosActivos();
  const cats = CAT_ORDEN.filter(c=>lista.some(p=>p.cat===c));
  const chips = document.getElementById('pos-chips');
  if(chips){
    chips.innerHTML = ['todas'].concat(cats).map(c=>
      `<button class="chip ${posCategoria===c?'on':''}" onclick="filtrarPosCategoria('${c}')">${c==='todas'?'Todas':CAT_LABELS[c]}</button>`
    ).join('');
  }

  const q = (document.getElementById('pos-buscar')?.value||'').trim().toLowerCase();
  const visibles = lista.filter(p=>
    (posCategoria==='todas' || p.cat===posCategoria) &&
    (!q || p.nombre.toLowerCase().includes(q))
  );

  if(!visibles.length){
    cont.innerHTML = '<div class="empty" style="grid-column:1/-1">No hay productos que coincidan. Agr\u00e9galos en Administrador.</div>';
    return;
  }

  let html = '';
  let catActual = null;
  visibles.forEach(p=>{
    if(p.cat !== catActual){
      catActual = p.cat;
      html += `<p class="section-title" style="grid-column:1/-1;margin:${html?'14px':'0'} 0 -6px">${CAT_LABELS[p.cat]||p.cat}</p>`;
    }
    const precio = Number(p.precio)||0;
    const precioTxt = precio > 0
      ? fmtBs(precio*(TASA_BCV||0)) + ' <span style="color:var(--text-3);font-weight:500">($' + precio.toFixed(2) + ')</span>'
      : '<span style="color:var(--red-600)">Sin precio</span>';
    let stockTxt = '';
    if(p.stock){
      const e = existencia(p.id);
      stockTxt = `<p class="st ${e<=0?'bajo':''}">${e} en existencia</p>`;
    }
    html += `
    <button class="pos-tile ${posOperacion===p.id?'selected':''}" onclick="seleccionarOperacion('${p.id}', ${posEsCredito})">
      <div class="ic">${p.icono||'\ud83d\udce6'}</div>
      <p class="t">${p.nombre}</p>
      <p class="p">${precioTxt}</p>
      ${stockTxt}
    </button>`;
  });
  cont.innerHTML = html;
}
function seleccionarOperacion(op, esCredito){
  posOperacion = op;
  posEsCredito = !!esCredito;
  renderPosTiles();
  const wrapScroll = document.getElementById('pos-form-wrap');
  if(wrapScroll) setTimeout(()=>wrapScroll.scrollIntoView({behavior:'smooth', block:'nearest'}), 30);
  const wrap = document.getElementById('pos-form-wrap');
  wrap.style.display='block';
  const opciones = clientes.map(c=>`<option value="${c.id}">${c.nombre}${c.formaPago==='credito'?' (crédito)':''}</option>`).join('');
  const necesitaCliente = op!=='botellon_nuevo' || posEsCredito;
  wrap.innerHTML = `
    <p class="section-title">${etiquetaOp(op)}${posEsCredito?' <span class="badge amber">A crédito</span>':''}</p>
    <div class="field"><label class="field-label">Cliente ${necesitaCliente?'':'(opcional)'}</label>
      <select id="pos-cliente"><option value="">Cliente de mostrador</option>${opciones}</select>
    </div>
    <div class="field"><label class="field-label">Cantidad</label><input type="number" id="pos-cantidad" min="1" value="1"></div>
    <div id="pos-saldo" style="font-size:12px;color:var(--blue-700);background:var(--blue-50);padding:8px 10px;border-radius:8px;margin-bottom:14px;display:none"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <span id="pos-total-label" style="font-size:13px;color:var(--text-2)">Total</span>
      <span id="pos-total" style="font-size:20px;font-weight:700">${fmtBs(precioBsOp(op))}${fmtUsd(precioBsOp(op))}</span>
    </div>
    <button class="primary" id="pos-confirmar-btn" style="width:100%" onclick="confirmarVenta()">${posEsCredito?'Registrar en su cuenta':'Cobrar y registrar'}</button>`;
  document.getElementById('pos-cantidad').addEventListener('input', actualizarTotalPos);
  document.getElementById('pos-cliente').addEventListener('change', actualizarSaldoPos);
  actualizarTotalPos();
  actualizarSaldoPos();
}
function actualizarTotalPos(){
  const cant = Number(document.getElementById('pos-cantidad').value)||0;
  document.getElementById('pos-total').innerHTML = fmtBs(cant*precioBsOp(posOperacion))+fmtUsd(cant*precioBsOp(posOperacion));
}
function clienteEsCredito(id){
  if(!id) return false;
  const c = clientes.find(c=>c.id===id);
  return !!(c && c.formaPago==='credito');
}
function actualizarSaldoPos(){
  const id = document.getElementById('pos-cliente').value;
  const box = document.getElementById('pos-saldo');
  const btn = document.getElementById('pos-confirmar-btn');
  const label = document.getElementById('pos-total-label');
  const esCredito = posEsCredito || clienteEsCredito(id);
  if(!id){
    if(posEsCredito){
      box.style.display='block';
      box.style.color='var(--red-600)'; box.style.background='var(--red-50)';
      box.innerHTML = 'Selecciona un cliente — una venta a crédito necesita a quién cargarle la deuda';
    }else{
      box.style.display='none';
    }
    if(btn) btn.textContent = posEsCredito ? 'Registrar en su cuenta' : 'Cobrar y registrar';
    if(label) label.textContent = posEsCredito ? 'Se suma a su cuenta' : 'Total';
    return;
  }
  const r = resumenEncargosCliente(id);
  box.style.color='var(--blue-700)'; box.style.background='var(--blue-50)';
  box.style.display='block';
  const txtPlanta = r.enPlanta ? `${r.enPlanta} botellones suyos en planta (${r.porProcesar} por procesar, ${r.porEntregar} listos)` : 'Sin botellones suyos en planta';
  box.innerHTML = txtPlanta + (esCredito ? '<br>Esta venta se sumará a su cuenta a crédito, no se cobra ahora' : '');
  if(btn) btn.textContent = esCredito ? 'Registrar en su cuenta' : 'Cobrar y registrar';
  if(label) label.textContent = esCredito ? 'Se suma a su cuenta' : 'Total';
}
async function confirmarVenta(){
  if(!TASA_BCV){ showToast('Esperando la tasa del día, intenta de nuevo en unos segundos'); return; }
  const prod = producto(posOperacion);
  if(prod && !(Number(prod.precio)>0)){
    showToast('\u00ab' + prod.nombre + '\u00bb no tiene precio. Config\u00faralo en Administrador antes de venderlo.');
    return;
  }
  const clienteId = document.getElementById('pos-cliente').value || null;
  const cantidad = Number(document.getElementById('pos-cantidad').value)||1;
  const total = cantidad*precioBsOp(posOperacion);
  const esCredito = posEsCredito || clienteEsCredito(clienteId);
  if(esCredito && !clienteId){ showToast('Selecciona un cliente para registrar la venta a crédito'); return; }

  // Aviso (no bloqueo) si el stock no alcanza: el negocio a veces vende algo que
  // todavia no cargo al inventario, pero debe enterarse de que quedara negativo.
  if(prod && prod.stock){
    const disp = existencia(prod.id);
    if(cantidad > disp){
      const ok = confirm('Solo hay ' + disp + ' de \u00ab' + prod.nombre + '\u00bb en inventario y vas a vender ' + cantidad +
        '.\n\nSi contin\u00faas, la existencia quedar\u00e1 en ' + (disp-cantidad) + '. \u00bfRegistrar la venta igual?');
      if(!ok) return;
    }
  }

  const venta = {id:uid(), clienteId, fecha:new Date().toISOString(), operador:'Empleado', operacion:posOperacion, cantidad, total, pagada: !esCredito, tasa: TASA_BCV};
  const rv = await agregarRegistros(tk('ventas'), venta);
  if(!rv) return;
  ventas = rv;

  if(prod && prod.stock){
    const rm = await agregarRegistros(tk('mov_inventario'), {
      id:uid(), prod:prod.id, tipo:'salida_venta', cantidad,
      fecha:new Date().toISOString(), origen:'pos',
      nota:'Venta' + (clienteId ? ' a ' + nombreCliente(clienteId) : ' de mostrador')
    });
    if(rm) movInv = rm;
  }
  showToast(esCredito ? 'Venta registrada en la cuenta del cliente' : 'Venta registrada correctamente');
  posOperacion=null;
  document.getElementById('pos-form-wrap').style.display='none';
  renderAll();
}

