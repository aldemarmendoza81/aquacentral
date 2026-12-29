// ---------- Init ----------
async function iniciar(){
  let user = null;
  try{
    const { data: sessionData } = await db.auth.getSession();
    user = sessionData && sessionData.session ? sessionData.session.user : null;
  }catch(e){
    console.error('Error de conexión', e);
    mostrarPantallaErrorConexion();
    return;
  }
  if(user && (user.is_anonymous || !user.email)){
    // Sesión anónima que quedó guardada de antes de tener cuentas reales —
    // ciérrala y pide el login de usuario/contraseña.
    await db.auth.signOut();
    user = null;
  }
  if(!user){
    mostrarPantallaLogin();
    return;
  }
  TENANT_ID = user.id;
  CUENTA_USUARIO = (user.email||'').replace(EMAIL_DOMINIO,'');
  CUENTA_CREADA = user.created_at;
  await cargarEstadoLicencia();
  if(!licenciaActiva && DIAS_PRUEBA <= 0){
    // Sin respuesta de la base no se puede decir que la licencia venció.
    if(licenciaSinConsultar){ mostrarPantallaErrorConexion(); return; }
    mostrarPantallaBloqueo();
    return;
  }
  loadAll();
  cargarTasaBcv();
  setInterval(()=>{ refrescarDatos(); revisarTasa(); }, 20000);
  document.addEventListener('visibilitychange', ()=>{ if(!document.hidden){ refrescarDatos(); revisarTasa(); } });
}

