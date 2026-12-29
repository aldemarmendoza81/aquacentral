// ---------- Administrador ----------
function renderAdminView(){
  renderCatalogoAdmin();
  document.getElementById('pr-nombre-negocio').value = NOMBRE_NEGOCIO;
  const nota = document.getElementById('pr-tasa-nota');
  if(nota) nota.textContent = notaTasaTexto();
  const tasaInput = document.getElementById('pr-tasa-manual');
  if(tasaInput) tasaInput.placeholder = TASA_BCV ? ('Tasa actual: ' + TASA_BCV.toLocaleString('es-VE')) : 'Ej: 220.50';
  const cuentaEl = document.getElementById('admin-cuenta-usuario');
  if(cuentaEl) cuentaEl.textContent = CUENTA_USUARIO || '—';
  const cuentaEl2 = document.getElementById('admin-cuenta-usuario-2');
  if(cuentaEl2) cuentaEl2.textContent = CUENTA_USUARIO || '—';
  const codigoEl = document.getElementById('admin-codigo-negocio');
  if(codigoEl) codigoEl.textContent = TENANT_ID || '—';
  const licEl = document.getElementById('admin-licencia-estado');
  if(licEl){
    if(licenciaActiva){
      licEl.innerHTML = `<div style="font-size:12px;color:var(--green-600);background:var(--green-50);padding:9px 10px;border-radius:8px;font-weight:600">✓ Licencia activa${LIC_VENCE ? ' — vence el ' + fmtFechaLic(LIC_VENCE) : ' — sin vencimiento'}</div>`;
    }else{
      licEl.innerHTML = `
        <p style="font-size:11.5px;color:var(--text-3);margin:0 0 8px">${DIAS_PRUEBA>0 ? `Prueba gratis: quedan ${DIAS_PRUEBA} día(s)` : 'Tu prueba gratis ya terminó'}. Para activar tu licencia, escríbele a tu proveedor.</p>
        <a href="${linkWhatsappLicencia()}" target="_blank" rel="noopener" class="primary" style="display:block;text-align:center;padding:10px;border-radius:8px;background:#16a34a;color:#fff;font-weight:600;font-size:13px;text-decoration:none">Pedir activación por WhatsApp</a>`;
    }
  }
}
async function cambiarContrasenaCuenta(){
  const nuevaEl = document.getElementById('cuenta-nueva-clave');
  const confirmarEl = document.getElementById('cuenta-confirmar-clave');
  const nueva = nuevaEl.value;
  const confirmar = confirmarEl.value;
  if(nueva.length < 6){ showToast('La contraseña debe tener al menos 6 caracteres'); return; }
  if(nueva !== confirmar){ showToast('Las contraseñas no coinciden'); return; }
  const { error } = await db.auth.updateUser({ password: nueva });
  if(error){ showToast('No se pudo cambiar: ' + error.message); return; }
  nuevaEl.value = '';
  confirmarEl.value = '';
  showToast('Contraseña actualizada');
}
// ---------- Catalogo (Administrador) ----------
const IDS_PROTEGIDOS = ['botellon_nuevo','recarga','hielo','desinfeccion'];  // usados por ventas y encargos viejos
function renderCatalogoAdmin(){
  const cont = document.getElementById('cat-lista');
  if(!cont) return;
  let html = '<div class="cat-row cat-head"><div>Producto</div><div style="text-align:right">USD</div><div class="mini">Stock</div><div class="mini">Activo</div><div></div></div>';
  let catActual = null;
  productosOrdenados().forEach(p=>{
    if(p.cat !== catActual){
      catActual = p.cat;
      html += '<p class="section-title" style="margin:12px 0 2px">' + (CAT_LABELS[p.cat]||p.cat) + '</p>';
    }
    const protegido = IDS_PROTEGIDOS.indexOf(p.id) >= 0;
    html += '<div class="cat-row" data-id="' + p.id + '">' +
      '<input type="text" class="cat-nombre" value="' + String(p.nombre).replace(/"/g,'&quot;') + '">' +
      '<input type="number" step="0.01" min="0" class="cat-precio" value="' + (Number(p.precio)||0) + '">' +
      '<div class="mini"><input type="checkbox" class="cat-stock" style="width:auto;margin:0"' + (p.stock?' checked':'') + '></div>' +
      '<div class="mini"><input type="checkbox" class="cat-activo" style="width:auto;margin:0"' + (p.activo!==false?' checked':'') + '></div>' +
      '<div>' + (protegido ? '' : '<button class="del-btn" title="Eliminar" onclick="eliminarProductoCatalogo(\'' + p.id + '\')">\u2715</button>') + '</div>' +
    '</div>';
  });
  cont.innerHTML = html;
  const nota = document.getElementById('pr-tasa-nota');
  if(nota) nota.textContent = notaTasaTexto();
}
async function guardarCatalogo(){
  document.querySelectorAll('#cat-lista .cat-row[data-id]').forEach(row=>{
    const p = producto(row.getAttribute('data-id'));
    if(!p) return;
    const nom = row.querySelector('.cat-nombre').value.trim();
    if(nom) p.nombre = nom;
    p.precio = Number(row.querySelector('.cat-precio').value)||0;
    p.stock  = row.querySelector('.cat-stock').checked;
    p.activo = row.querySelector('.cat-activo').checked;
  });
  sincronizarPrecios();
  await save(tk('catalogo'), catalogo);
  await save(tk('precios'), PRECIOS);   // respaldo compatible con versiones anteriores
  showToast('Cat\u00e1logo y precios actualizados');
  renderAll();
}
function slugProducto(nombre){
  const base = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,28) || 'producto';
  let id = base, n = 2;
  while(catalogo.some(p=>p.id===id)){ id = base + '_' + n; n++; }
  return id;
}
async function agregarProductoCatalogo(){
  const nombre = document.getElementById('cat-nuevo-nombre').value.trim();
  const precio = Number(document.getElementById('cat-nuevo-precio').value)||0;
  const cat = document.getElementById('cat-nuevo-cat').value;
  const stock = document.getElementById('cat-nuevo-stock').checked;
  if(!nombre){ showToast('Escribe el nombre del producto'); return; }
  if(catalogo.some(p=>p.nombre.toLowerCase() === nombre.toLowerCase())){ showToast('Ya existe un producto con ese nombre'); return; }
  const iconos = {botellon:'\ud83d\udca7', pote:'\ud83e\udea3', accesorio:'\ud83d\udce6', hielo:'\u2744', servicio:'\ud83d\udee0'};
  catalogo.push({id:slugProducto(nombre), nombre, icono:iconos[cat]||'\ud83d\udce6', cat, precio, stock, activo:true});
  sincronizarPrecios();
  await save(tk('catalogo'), catalogo);
  await save(tk('precios'), PRECIOS);
  document.getElementById('cat-nuevo-nombre').value = '';
  document.getElementById('cat-nuevo-precio').value = '';
  showToast('Producto agregado al cat\u00e1logo');
  renderAll();
}
async function eliminarProductoCatalogo(id){
  const p = producto(id); if(!p) return;
  const tieneVentas = ventas.some(v=>v.operacion===id);
  const tieneMovs = movInv.some(m=>m.prod===id);
  if(tieneVentas || tieneMovs){
    showToast('\u00ab' + p.nombre + '\u00bb ya tiene historial. Desmarca \u00abActivo\u00bb para esconderlo sin perder los registros.');
    return;
  }
  if(!confirm('\u00bfEliminar \u00ab' + p.nombre + '\u00bb del cat\u00e1logo?')) return;
  catalogo = catalogo.filter(x=>x.id!==id);
  sincronizarPrecios();
  await save(tk('catalogo'), catalogo);
  await save(tk('precios'), PRECIOS);
  showToast('Producto eliminado');
  renderAll();
}
async function guardarNombreNegocio(){
  NOMBRE_NEGOCIO = document.getElementById('pr-nombre-negocio').value.trim();
  await save(tk('nombre_negocio'), NOMBRE_NEGOCIO);
  showToast('Nombre guardado');
}
async function cambiarPin(){
  const nueva = document.getElementById('admin-nueva-clave').value.trim();
  if(nueva.length<4){ showToast('La clave debe tener al menos 4 caracteres'); return; }
  adminPin = nueva;
  await save(tk('admin_pin'), adminPin);
  document.getElementById('admin-nueva-clave').value='';
  showToast('Clave actualizada');
}

