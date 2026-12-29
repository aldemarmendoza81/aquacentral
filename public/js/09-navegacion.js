// ---------- Navegación ----------
document.querySelectorAll('nav button').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    const vista = btn.dataset.view;
    if(VISTAS_PROTEGIDAS.includes(vista) && !adminUnlocked){
      vistaPendiente = vista;
      accionPendiente = null;   // descarta una acción cancelada antes
      cerrarMenu();             // en teléfono el menú tapaba esta ventana
      document.getElementById('pin-input').value='';
      openModal('modal-pin');
      return;
    }
    irAVista(vista);
  });
});
const TITULOS_VISTA = {inicio:'Inicio', pos:'Punto de venta', clientes:'Clientes', creditos:'Créditos',
  encargos:'Botellones en planta', inventario:'Inventario', gastos:'Gastos', reportes:'Reportes', admin:'Administrador'};
function alternarMenu(){
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('menu-backdrop');
  const abierto = sb.classList.toggle('abierto');
  bd.classList.toggle('show', abierto);
}
function cerrarMenu(){
  document.getElementById('sidebar').classList.remove('abierto');
  document.getElementById('menu-backdrop').classList.remove('show');
}
function irAVista(vista){
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active', b.dataset.view===vista));
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-'+vista).classList.add('active');
  const tb = document.getElementById('topbar-vista');
  if(tb) tb.textContent = TITULOS_VISTA[vista] || '';
  cerrarMenu();
  window.scrollTo(0,0);
  renderAll();
}
function requiereAdmin(accion){
  if(adminUnlocked){ cerrarMenu(); accion(); return; }
  accionPendiente = accion;
  vistaPendiente = null;
  cerrarMenu();
  document.getElementById('pin-input').value='';
  openModal('modal-pin');
}
function verificarPin(){
  // Hasta leer los datos no se conoce la clave real del negocio.
  if(!datosCargados){ showToast('Cargando los datos. Intenta de nuevo en unos segundos'); return; }
  const val = document.getElementById('pin-input').value.trim();
  if(val === adminPin){
    adminUnlocked = true;
    closeModal('modal-pin');
    showToast('Acceso de administrador concedido');
    if(accionPendiente){
      const fn = accionPendiente;
      accionPendiente = null;
      fn();
    }else{
      irAVista(vistaPendiente || 'admin');
      vistaPendiente=null;
    }
    renderAdminStatus();
  } else {
    showToast('Clave incorrecta');
  }
}
function cerrarSesionAdmin(){
  adminUnlocked=false;
  showToast('Sesión de administrador cerrada');
  irAVista('inicio');
  renderAdminStatus();
}
function renderAdminStatus(){
  document.getElementById('admin-status').textContent = adminUnlocked ? '🔓 Modo administrador activo' : '';
  const negEl = document.getElementById('negocio-status');
  if(negEl) negEl.textContent = CUENTA_USUARIO ? ('👤 ' + CUENTA_USUARIO) : '';
}

function openModal(id){ document.getElementById(id).classList.add('show'); }
function closeModal(id){ document.getElementById(id).classList.remove('show'); }

