// ---------- Cuenta del negocio (login) + licencia ----------
// La cuenta con la que el negocio inicia sesión ES su identidad: TENANT_ID es
// el id de esa cuenta (auth.uid()), así que es la misma en cualquier dispositivo
// donde ese negocio inicie sesión, y coincide con el owner_id que exige Row
// Level Security en Supabase.
const WHATSAPP_PROVEEDOR = '584125193973';
let TENANT_ID = null;       // id de la cuenta del negocio (auth.uid())
let CUENTA_USUARIO = null;  // nombre de usuario visible (sin el dominio falso)
let CUENTA_CREADA = null;   // fecha de creación de la cuenta
let licenciaActiva = false;
let licenciaSinConsultar = false; // true si no se pudo preguntar a la base
let LIC_VENCE = null;       // fecha de vencimiento de la licencia (null = sin vencimiento)
let DIAS_PRUEBA = 0;        // días de prueba restantes, calculados en el servidor
// La licencia se decide en Supabase (tabla licencias + función estado_licencia).
// El navegador solo consulta; no puede activarse solo, y la base de datos
// bloquea el guardado si la prueba venció y no hay licencia vigente.
async function cargarEstadoLicencia(){
  try{
    let { data, error } = await db.rpc('estado_licencia');
    if(error){   // un corte de un instante: se intenta una vez más
      await new Promise(r=>setTimeout(r, 1000));
      ({ data, error } = await db.rpc('estado_licencia'));
    }
    if(error) throw error;
    licenciaSinConsultar = false;
    licenciaActiva = !!(data && data.licencia_activa);
    LIC_VENCE = data ? data.vence : null;
    DIAS_PRUEBA = data ? (data.dias_prueba_restantes||0) : 0;
  }catch(e){
    console.error('No se pudo consultar la licencia', e);
    licenciaActiva = false;
    licenciaSinConsultar = true;
    const dias = CUENTA_CREADA ? Math.floor((Date.now() - new Date(CUENTA_CREADA).getTime()) / 86400000) : 0;
    DIAS_PRUEBA = Math.max(15 - dias, 0);
  }
  return licenciaActiva;
}
function linkWhatsappLicencia(){
  const msg = `Hola, quiero activar la licencia de AquaCentral. Mi usuario es: ${CUENTA_USUARIO||''}`;
  return `https://wa.me/${WHATSAPP_PROVEEDOR}?text=${encodeURIComponent(msg)}`;
}
function fmtFechaLic(f){
  try{ return new Date(f+'T00:00:00').toLocaleDateString('es-VE'); }catch(e){ return f; }
}
function tk(key){ return TENANT_ID + '::' + key; }
// Fechas SIEMPRE en hora local del negocio. Antes se usaba toISOString() (UTC):
// en Venezuela (UTC-4) toda venta hecha después de las 8:00 pm caía en el día
// siguiente y desaparecía del "reporte de hoy".
function fechaISO(d){
  const x = (d instanceof Date) ? d : new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function hoyISO(){ return fechaISO(new Date()); }
// Día calendario de un registro, sirva su fecha como 'YYYY-MM-DD' o como ISO completo.
function diaDe(reg){
  const f = reg && reg.fecha;
  if(typeof f === 'string' && f.length === 10) return f;
  return f ? fechaISO(f) : '';
}
function fmtBs(n){ return 'Bs ' + Number(n||0).toLocaleString('es-VE',{maximumFractionDigits:0}); }
function precioBsOp(op){ return (PRECIOS[op]||0) * (TASA_BCV||0); }
function fmtUsd(n){
  if(!TASA_BCV) return '';
  const usd = Number(n||0)/TASA_BCV;
  return ' <span style="color:var(--text-3);font-weight:400;font-size:0.75em">($' + usd.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) + ')</span>';
}
// Trae la tasa BCV del día. Si el negocio ya la ajustó a mano hoy, respeta ese
// valor y no lo pisa con la API — antes se sobreescribía siempre, por eso la
// tasa manual "no se guardaba" en la práctica.
let tasaConsultada = false;  // true cuando terminó la primera consulta
let tasaUltimaConsulta = 0;  // momento del último intento
let tasaCambiosManuales = 0; // sube cada vez que el negocio fija la tasa a mano
async function cargarTasaBcv(){
  await obtenerTasaBcv();
  renderAll();
}
async function obtenerTasaBcv(){
  const manualesAntes = tasaCambiosManuales;
  tasaUltimaConsulta = Date.now();
  let puedeGuardar = !!TENANT_ID;
  let cache = null;
  if(TENANT_ID){
    // Si no se pudo leer, puede haber una tasa manual guardada: no se pisa.
    try{ cache = await leerValor(tk('tasa_bcv_cache')); }catch(e){ puedeGuardar = false; }
    if(cache && cache.valor && cache.manual && cache.fecha === hoyISO()){
      TASA_BCV = cache.valor;
      TASA_BCV_ES_MANUAL = true;
      TASA_BCV_FECHA = cache.fecha;
      tasaConsultada = true;
      return;
    }
  }
  try{
    const limite = window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(15000) } : {};
    const r = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', limite);
    const data = await r.json();
    if(!data || !data.promedio) throw new Error('La respuesta no trae la tasa');
    // Si la fijaron a mano mientras se consultaba, manda la del negocio.
    if(manualesAntes === tasaCambiosManuales){
      TASA_BCV = data.promedio;
      TASA_BCV_ES_MANUAL = false;
      TASA_BCV_FECHA = hoyISO();
      const yaGuardada = cache && !cache.manual && cache.valor === TASA_BCV && cache.fecha === TASA_BCV_FECHA;
      if(puedeGuardar && !yaGuardada) await save(tk('tasa_bcv_cache'), { valor: TASA_BCV, fecha: TASA_BCV_FECHA, manual:false });
    }
  }catch(e){
    console.error('No se pudo obtener la tasa BCV', e);
    if(TENANT_ID){
      const cache = await safeGet(tk('tasa_bcv_cache'));
      if(cache && cache.valor && manualesAntes === tasaCambiosManuales){
        TASA_BCV = cache.valor;
        TASA_BCV_ES_MANUAL = !!cache.manual;
        TASA_BCV_FECHA = cache.fecha || null;
      }
    }
  }
  tasaConsultada = true;
}
// Mantiene la tasa al día en los negocios que nunca cierran la app. Consulta al
// cambiar el día y cada hora (tras la medianoche el servicio puede tardar en
// publicar la nueva). Si la de hoy no se consigue, reintenta cada 2 minutos.
let tasaRevisando = false, tasaPorMostrar = false;
async function revisarTasa(){
  if(!TENANT_ID || !datosCargados || !tasaConsultada || tasaRevisando) return;
  renderAvisoTasa();
  // Redibujar borraría lo que alguien esté escribiendo: se espera a que termine.
  if(usuarioOcupado() || document.getElementById('view-admin').classList.contains('active')) return;
  if(tasaPorMostrar){ tasaPorMostrar = false; renderAll(); }
  const espera = TASA_BCV_FECHA === hoyISO() ? 3600000 : 120000;
  if(Date.now() - tasaUltimaConsulta < espera) return;
  tasaRevisando = true;
  try{
    const antes = TASA_BCV + '|' + TASA_BCV_FECHA + '|' + TASA_BCV_ES_MANUAL;
    await obtenerTasaBcv();
    if(antes !== TASA_BCV + '|' + TASA_BCV_FECHA + '|' + TASA_BCV_ES_MANUAL){
      if(document.getElementById('pos-total') && posOperacion) actualizarTotalPos();
      if(usuarioOcupado()) tasaPorMostrar = true; else renderAll();
    }
    renderAvisoTasa();
  }finally{ tasaRevisando = false; }
}
// Aviso en el punto de venta cuando se está cobrando con una tasa que no es la de hoy.
function renderAvisoTasa(){
  const el = document.getElementById('pos-aviso-tasa');
  if(!el) return;
  const alDia = TASA_BCV && TASA_BCV_FECHA === hoyISO();
  if(!tasaConsultada || alDia){ el.style.display = 'none'; return; }
  const texto = TASA_BCV
    ? 'Estás cobrando con la tasa del ' + (TASA_BCV_FECHA ? fmtFechaLic(TASA_BCV_FECHA) : 'último día guardado') + ' (Bs ' + TASA_BCV.toLocaleString('es-VE') + '). No se pudo obtener la de hoy.'
    : 'No hay tasa del dólar. Sin ella no se puede cobrar.';
  document.getElementById('pos-aviso-tasa-txt').textContent = texto;
  el.style.display = 'flex';
}
function ponerTasaAMano(){
  requiereAdmin(()=>{ irAVista('admin'); document.getElementById('pr-tasa-manual').focus(); });
}
// El negocio fija la tasa de hoy a mano (respaldo cuando la API falla, o para
// corregirla si sale distinta a la que él está usando para cobrar).
async function guardarTasaManual(){
  const input = document.getElementById('pr-tasa-manual');
  const valor = Number(input && input.value);
  if(!valor || valor <= 0){ showToast('Escribe una tasa válida'); return; }
  tasaCambiosManuales++;
  TASA_BCV = valor;
  TASA_BCV_ES_MANUAL = true;
  TASA_BCV_FECHA = hoyISO();
  await save(tk('tasa_bcv_cache'), { valor, fecha: TASA_BCV_FECHA, manual:true });
  if(input) input.value = '';
  showToast('Tasa guardada: Bs ' + valor.toLocaleString('es-VE') + ' por dólar');
  renderAll();
}
function showToast(msg){
  const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),2200);
}

function mostrarPantallaBloqueo(){
  document.body.innerHTML = `
  <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f8fafc;font-family:Inter,sans-serif;padding:20px">
    <div style="max-width:420px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:32px;text-align:center;box-shadow:0 4px 20px rgba(0,0,0,0.06)">
      <div style="width:56px;height:56px;border-radius:14px;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20px;margin:0 auto 16px">AC</div>
      <h2 style="margin:0 0 8px;font-size:20px;color:#0f172a">${LIC_VENCE ? 'Tu licencia venció' : 'Tu prueba de 15 días terminó'}</h2>
      <p style="color:#64748b;font-size:14px;margin:0 0 20px">Tus datos están guardados. Para seguir usando AquaCentral, escríbele a tu proveedor y activará tu cuenta.</p>
      <p style="font-size:12px;color:#94a3b8;margin:0 0 4px">Tu usuario:</p>
      <div style="font-family:monospace;font-size:15px;font-weight:700;background:#f1f5f9;padding:10px;border-radius:8px;margin-bottom:20px;color:#334155">${CUENTA_USUARIO||'—'}</div>
      <a href="${linkWhatsappLicencia()}" target="_blank" rel="noopener" style="display:block;width:100%;box-sizing:border-box;padding:12px;background:#16a34a;color:#fff;border-radius:8px;font-weight:600;font-size:14px;text-decoration:none;margin-bottom:10px">Pedir activación por WhatsApp</a>
      <button onclick="location.reload()" style="width:100%;padding:12px;background:#fff;color:#2563eb;border:1px solid #2563eb;border-radius:8px;font-weight:600;font-size:14px;cursor:pointer">Ya me activaron — entrar</button>
      <p style="font-size:12px;color:#94a3b8;margin-top:14px"><a href="javascript:void(0)" onclick="cerrarSesionNegocio()" style="color:#94a3b8">Cerrar sesión</a></p>
    </div>
  </div>`;
}

