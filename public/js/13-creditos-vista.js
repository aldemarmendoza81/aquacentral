// ---------- Créditos (vista) ----------
function renderCreditosView(){
  const creditoClientes = clientes.filter(c=>clienteConCuentaCredito(c.id));
  let totalPorCobrar=0, vencidos=0;
  const filas = creditoClientes.map(c=>{
    const est = estadoCreditoCliente(c.id);
    totalPorCobrar += est.saldo;
    if(est.vencido) vencidos++;
    return {c, est};
  });
  document.getElementById('creditos-stats').innerHTML = `
    <div class="card"><p class="stat-label">Por cobrar</p><p class="stat-value accent">${fmtBs(totalPorCobrar)}${fmtUsd(totalPorCobrar)}</p></div>
    <div class="card"><p class="stat-label">Clientes a crédito</p><p class="stat-value">${creditoClientes.length}</p></div>
    <div class="card"><p class="stat-label">Vencidos</p><p class="stat-value" style="color:var(--red-600)">${vencidos}</p></div>`;
  const sel = document.getElementById('cred-cliente');
  sel.innerHTML = creditoClientes.length ? creditoClientes.map(c=>`<option value="${c.id}">${c.nombre}</option>`).join('') : '<option value="">Sin clientes a crédito</option>';
  const tbody = document.querySelector('#creditos-tabla tbody');
  tbody.innerHTML = filas.length ? filas.map(({c,est})=>`
    <tr>
      <td>${c.nombre}${est.vencido?' <span class="badge red" style="margin-left:4px">Vencido</span>':''}</td>
      <td style="text-transform:capitalize">${c.cicloPago==='mensual'?'Mensual':'Quincenal'}</td>
      <td style="text-align:right"><a href="javascript:void(0)" onclick="mostrarComprobanteCredito('${c.id}')" style="color:inherit;text-decoration:none">${fmtBs(est.saldo)}${fmtUsd(est.saldo)} 🧾</a></td>
    </tr>`).join('') : '<tr><td colspan="3" class="empty">Sin clientes a crédito</td></tr>';
}

