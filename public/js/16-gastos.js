// ---------- Gastos ----------
function renderGastosView(){
  const tbody = document.querySelector('#gastos-tabla tbody');
  const recientes = [...gastos].sort((a,b)=>new Date(b.fecha)-new Date(a.fecha)).slice(0,10);
  tbody.innerHTML = recientes.length ? recientes.map(g=>`
    <tr><td>${g.descripcion||'—'}</td><td><span class="badge gray">${g.categoria}</span></td><td style="text-align:right">${fmtBs(g.monto)}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">Sin gastos registrados</td></tr>';
}
async function registrarGasto(){
  const categoria = document.getElementById('gasto-categoria').value;
  const descripcion = document.getElementById('gasto-desc').value.trim();
  const monto = Number(document.getElementById('gasto-monto').value)||0;
  if(!monto){ showToast('Indica un monto'); return; }
  const r = await agregarRegistros(tk('gastos'), {id:uid(), categoria, descripcion, monto, fecha:new Date().toISOString(), tasa: TASA_BCV});
  if(!r) return;
  gastos = r;
  document.getElementById('gasto-desc').value=''; document.getElementById('gasto-monto').value='';
  showToast('Gasto registrado');
  renderAll();
}

