// ---------- Aislamiento de datos por negocio (evita mezclar clientes) ----------
// Cada negocio inicia sesión con su propia cuenta (usuario + contraseña).
// Las políticas de Row Level Security en la tabla app_data solo dejan ver/
// escribir filas cuyo owner_id coincida con esa cuenta, así que aunque dos
// negocios usen el mismo archivo y la misma clave pública, la base de datos
// misma bloquea el cruce — y como es una cuenta y no algo atado al navegador,
// el mismo negocio ve sus datos igual en cualquier dispositivo donde inicie
// sesión.
const EMAIL_DOMINIO = '@aquacentral.local'; // Supabase Auth requiere un correo; lo generamos a partir del usuario
function usuarioAEmail(usuario){
  return usuario.trim().toLowerCase().replace(/[^a-z0-9._-]/g,'') + EMAIL_DOMINIO;
}

function mostrarPantallaErrorConexion(){
  document.body.insertAdjacentHTML('beforeend', `
  <div id="overlay-error-conexion" style="position:fixed;inset:0;background:rgba(18,40,61,0.55);display:flex;align-items:center;justify-content:center;z-index:100;font-family:Inter,sans-serif;padding:20px">
    <div style="max-width:420px;width:100%;background:#fff;border-radius:14px;padding:28px;text-align:center">
      <h2 style="margin:0 0 8px;font-size:18px;color:#0f172a">No se pudo conectar con la base de datos</h2>
      <p style="color:#64748b;font-size:13.5px;margin:0 0 18px;line-height:1.5">Verifica tu conexión a internet e inténtalo de nuevo.</p>
      <button onclick="location.reload()" style="width:100%;padding:11px;background:#2563eb;color:#fff;border:none;border-radius:8px;font-weight:600;font-size:14px;cursor:pointer">Reintentar</button>
    </div>
  </div>`);
}

let modoLogin = 'login'; // 'login' | 'signup'
function mostrarPantallaLogin(){
  document.body.innerHTML = `
  <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f8fafc;font-family:Inter,sans-serif;padding:20px">
    <div style="max-width:380px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:32px;box-shadow:0 4px 20px rgba(0,0,0,0.06)">
      <div style="width:56px;height:56px;border-radius:14px;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20px;margin:0 auto 16px">AC</div>
      <h2 style="margin:0 0 6px;font-size:20px;color:#0f172a;text-align:center">${modoLogin==='login' ? 'Inicia sesión' : 'Crea tu cuenta'}</h2>
      <p style="color:#64748b;font-size:13px;margin:0 0 20px;text-align:center">${modoLogin==='login' ? 'Entra con el usuario y la contraseña de tu negocio' : 'Regístrate y empieza tu prueba gratis de 15 días'}</p>
      ${modoLogin==='signup' ? `<input id="login-negocio" placeholder="Nombre del negocio" autocomplete="organization" style="width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;margin-bottom:6px">
      <p style="font-size:11px;color:#94a3b8;margin:0 0 10px">Aparecerá en tus comprobantes de crédito — lo podrás cambiar luego en Administrador</p>` : ''}
      <input id="login-usuario" placeholder="Usuario" autocomplete="username" style="width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;margin-bottom:6px" onkeydown="if(event.key==='Enter')document.getElementById('login-clave').focus()">
      <p style="font-size:11px;color:#94a3b8;margin:0 0 10px">Solo letras, números, puntos o guiones — sin espacios ni tildes</p>
      <input id="login-clave" type="password" placeholder="Contraseña" autocomplete="${modoLogin==='login'?'current-password':'new-password'}" style="width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;margin-bottom:10px">
      ${modoLogin==='signup' ? `<input id="login-clave2" type="password" placeholder="Confirmar contraseña" autocomplete="new-password" style="width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;margin-bottom:10px">` : ''}
      <button id="login-btn" onclick="enviarLogin()" style="width:100%;padding:12px;background:#2563eb;color:#fff;border:none;border-radius:8px;font-weight:600;font-size:14px;cursor:pointer;margin-top:4px">${modoLogin==='login' ? 'Entrar' : 'Crear cuenta'}</button>
      <p id="login-error" style="color:#dc2626;font-size:13px;margin-top:10px;min-height:16px;text-align:center"></p>
      <p style="text-align:center;font-size:12.5px;color:#64748b;margin-top:6px">
        ${modoLogin==='login' ? '¿No tienes cuenta? ' : '¿Ya tienes cuenta? '}
        <a href="javascript:void(0)" onclick="cambiarModoLogin()" style="color:#2563eb;font-weight:600">${modoLogin==='login' ? 'Crear una' : 'Inicia sesión'}</a>
      </p>
    </div>
  </div>`;
}
function cambiarModoLogin(){
  modoLogin = modoLogin==='login' ? 'signup' : 'login';
  mostrarPantallaLogin();
}
async function enviarLogin(){
  const usuario = document.getElementById('login-usuario').value.trim();
  const clave = document.getElementById('login-clave').value;
  const errEl = document.getElementById('login-error');
  const btn = document.getElementById('login-btn');
  errEl.textContent = '';
  if(usuario.replace(/[^a-z0-9._-]/gi,'').length < 3){ errEl.textContent = 'El usuario debe tener al menos 3 caracteres.'; return; }
  if(!clave){ errEl.textContent = 'Escribe tu contraseña.'; return; }
  const email = usuarioAEmail(usuario);
  btn.disabled = true;
  try{
    if(modoLogin==='signup'){
      const nombreNegocio = document.getElementById('login-negocio').value.trim();
      const clave2 = document.getElementById('login-clave2').value;
      if(!nombreNegocio){ errEl.textContent = 'Escribe el nombre de tu negocio.'; btn.disabled=false; return; }
      if(clave.length < 6){ errEl.textContent = 'La contraseña debe tener al menos 6 caracteres.'; btn.disabled=false; return; }
      if(clave !== clave2){ errEl.textContent = 'Las contraseñas no coinciden.'; btn.disabled=false; return; }
      const { data, error } = await db.auth.signUp({ email, password: clave });
      if(error){
        const m = String(error.message||'').toLowerCase();
        errEl.textContent = (m.includes('already') || m.includes('registrad')) ? 'Ese usuario ya existe. Inicia sesión en vez de crear cuenta.' : ('No se pudo crear la cuenta: ' + error.message);
        btn.disabled = false;
        return;
      }
      if(!data.session){
        // El proyecto exige confirmar el correo antes de dejar entrar — con un
        // usuario en vez de correo real, esa confirmación nunca puede llegar.
        errEl.textContent = 'La cuenta se creó pero no se pudo iniciar sesión automáticamente. Dile a tu proveedor que revise la configuración de Supabase (confirmación de correo).';
        btn.disabled = false;
        return;
      }
      // Guarda el nombre del negocio de una vez, para que salga en los
      // comprobantes de crédito desde la primera venta.
      TENANT_ID = data.session.user.id;
      await save(tk('nombre_negocio'), nombreNegocio);
    }else{
      const { error } = await db.auth.signInWithPassword({ email, password: clave });
      if(error){
        errEl.textContent = 'Usuario o contraseña incorrectos.';
        btn.disabled = false;
        return;
      }
    }
    location.reload();
  }catch(e){
    console.error('Error de autenticación', e);
    errEl.textContent = 'No se pudo conectar. Verifica tu internet e intenta de nuevo.';
    btn.disabled = false;
  }
}
async function cerrarSesionNegocio(){
  if(!confirm('¿Cerrar sesión de este negocio en este dispositivo?')) return;
  await db.auth.signOut();
  location.reload();
}
async function copiarCodigoNegocio(){
  if(!TENANT_ID){ showToast('Todavía no hay una cuenta activa'); return; }
  try{
    await navigator.clipboard.writeText(TENANT_ID);
    showToast('Código copiado — pégalo donde le mandes el mensaje a tu proveedor');
  }catch(e){
    prompt('Copia este código y envíaselo a tu proveedor:', TENANT_ID);
  }
}

