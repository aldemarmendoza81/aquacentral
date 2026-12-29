// Lee un valor. Devuelve null SOLO si de verdad no existe; si la lectura falla
// (sin internet, base caída) lanza el error. Quien vaya a escribir según lo que
// leyó debe usar esta: confundir "falló" con "no hay datos" hacía que un corte
// al abrir guardara valores de fábrica encima de los datos del negocio.
async function leerValor(key){
  const { data, error } = await db.from('app_data').select('value').eq('key', key).maybeSingle();
  if(error) throw error;
  return data ? data.value : null;
}
// Lectura tolerante, solo para mostrar: si falla, devuelve null.
async function safeGet(key){
  try{ return await leerValor(key); }catch(e){ return null; }
}
// Crea un valor que todavía no existe. Nunca reemplaza uno guardado: si la fila
// ya existe, la base rechaza la inserción y se lanza el error.
async function crearInicial(key, value){
  const { error } = await db.from('app_data').insert({ key, value, owner_id: TENANT_ID, updated_at: new Date().toISOString() });
  if(error) throw error;
}
async function save(key, value){
  try{
    if(!TENANT_ID) throw new Error('Sin sesión de negocio');
    const { error } = await db.from('app_data').upsert({ key, value, owner_id: TENANT_ID, updated_at: new Date().toISOString() });
    if(error) throw error;
  }catch(e){
    console.error('Error guardando '+key, e);
    showToast('No se pudo guardar. Intenta de nuevo.');
  }
}

// ---------- Escritura segura con varios dispositivos a la vez ----------
// Cada colección se guarda como un solo bloque JSON. Si el dueño y el empleado
// tienen la app abierta al mismo tiempo, cada uno con su copia en memoria, el
// último en guardar borra en silencio lo que registró el otro (una venta que
// simplemente desaparece y no cuadra en caja al cerrar el día).
//
// Para evitarlo, ninguna operación guarda su copia local: lee la versión más
// reciente del servidor, le aplica el cambio y la escribe usando updated_at
// como control de versión. Si otro dispositivo escribió en el medio, la
// escritura no toca ninguna fila y se reintenta sobre la versión nueva.
let guardandoAhora = false;

async function leerConVersion(key){
  const { data, error } = await db.from('app_data').select('value, updated_at').eq('key', key).maybeSingle();
  if(error) throw error;
  return data ? { valor: data.value, version: data.updated_at } : { valor: null, version: null };
}

// mutar(arr) recibe la copia fresca del servidor. Puede modificarla en sitio,
// devolver un arreglo nuevo, o devolver false para cancelar la escritura.
// Devuelve el arreglo ya guardado, o null si no se pudo guardar.
async function mutarColeccion(key, mutar, intentos = 5){
  if(!TENANT_ID){ showToast('Sin sesión de negocio'); return null; }
  guardandoAhora = true;
  try{
    for(let i=0; i<intentos; i++){
      const { valor, version } = await leerConVersion(key);
      const base = Array.isArray(valor) ? valor : [];
      const copia = JSON.parse(JSON.stringify(base));
      const salida = mutar(copia);
      if(salida === false) return base;
      const nuevo = Array.isArray(salida) ? salida : copia;
      const ahora = new Date().toISOString();
      if(version === null){
        const { error } = await db.from('app_data').insert({ key, value: nuevo, owner_id: TENANT_ID, updated_at: ahora });
        if(error){ if(i < intentos-1) continue; throw error; }
        return nuevo;
      }
      const { data, error } = await db.from('app_data')
        .update({ value: nuevo, updated_at: ahora })
        .eq('key', key).eq('owner_id', TENANT_ID).eq('updated_at', version)
        .select('key');
      if(error) throw error;
      if(data && data.length) return nuevo;
      // Otro dispositivo guardó primero: se vuelve a leer y se reintenta.
      await new Promise(r=>setTimeout(r, 120 + Math.random()*250));
    }
    showToast('Otro dispositivo está guardando al mismo tiempo. Intenta de nuevo.');
    return null;
  }catch(e){
    console.error('Error guardando '+key, e);
    showToast('No se pudo guardar. Revisa tu conexión e intenta de nuevo.');
    return null;
  }finally{
    guardandoAhora = false;
  }
}

async function agregarRegistros(key, ...registros){
  return mutarColeccion(key, arr => { registros.forEach(r=>arr.push(r)); });
}
async function actualizarRegistro(key, id, cambios){
  return mutarColeccion(key, arr => {
    const x = arr.find(r=>r.id===id);
    if(!x) return false;
    Object.assign(x, typeof cambios==='function' ? cambios(x) : cambios);
  });
}
async function eliminarRegistro(key, id){
  return mutarColeccion(key, arr => arr.filter(r=>r.id!==id));
}

// Relee las colecciones cada cierto tiempo para que el dueño vea lo que
// registra el empleado sin tener que recargar la página.
let refrescando = false;
// Hay una ventana abierta o alguien está escribiendo.
function usuarioOcupado(){
  if(document.querySelector('.modal-overlay.show')) return true;
  const act = document.activeElement;
  return !!(act && ['INPUT','SELECT','TEXTAREA'].includes(act.tagName));
}
async function refrescarDatos(){
  if(refrescando || guardandoAhora || !TENANT_ID || !datosCargados) return;
  if(usuarioOcupado()) return;
  refrescando = true;
  try{
    const keys = ['clientes','ventas','encargos','mov_inventario','catalogo','gastos','pagos_credito'].map(tk);
    const r = await Promise.all(keys.map(k=>safeGet(k)));
    const huella = () => [clientes,ventas,encargos,movInv,catalogo,gastos,pagosCredito].map(a=>a.length).join('|')
      + '#' + JSON.stringify(encargos.map(e=>[e.id,e.listos,e.entregados]));
    const antes = huella();
    if(r[0]) clientes = r[0];
    if(r[1]) ventas = r[1];
    if(r[2]) encargos = r[2];
    if(r[3]) movInv = r[3];
    if(r[4]){ catalogo = fusionarCatalogo(r[4]); sincronizarPrecios(); }
    if(r[5]) gastos = r[5];
    if(r[6]) pagosCredito = r[6];
    if(huella() !== antes) renderAll();
  }catch(e){
    console.error('No se pudo refrescar', e);
  }finally{
    refrescando = false;
  }
}

function seedClientes(){
  return [
    {id:uid(), nombre:'Restaurante El Sabor', telefono:'0412-555-0199', tipo:'restaurante', creado:hoyISO()},
    {id:uid(), nombre:'Familia Pérez', telefono:'0414-222-3344', tipo:'residencial', creado:hoyISO()},
    {id:uid(), nombre:'Panadería Central', telefono:'0424-777-1122', tipo:'empresa', creado:hoyISO()}
  ];
}

// Borra TODO lo del negocio: exige la clave de administrador, escribir BORRAR y
// deja antes un respaldo completo en el dispositivo.
function pedirBorrarDatos(){
  requiereAdmin(()=>{
    document.getElementById('borrar-confirmar').value = '';
    revisarTextoBorrar();
    openModal('modal-borrar');
    document.getElementById('borrar-confirmar').focus();
  });
}
function textoBorrarCorrecto(){
  return document.getElementById('borrar-confirmar').value.trim().toUpperCase() === 'BORRAR';
}
function revisarTextoBorrar(){
  document.getElementById('borrar-btn').disabled = !textoBorrarCorrecto();
}
let borrandoDatos = false;
async function borrarTodosLosDatos(){
  if(borrandoDatos || !textoBorrarCorrecto()) return;
  borrandoDatos = true;
  guardandoAhora = true;
  const btn = document.getElementById('borrar-btn');
  btn.disabled = true; btn.textContent = 'Borrando...';
  let respaldado = false;
  try{
    // El respaldo sale de lo que hay en la base ahora mismo, no de la pantalla:
    // otro dispositivo pudo registrar algo. Si no se puede leer, no se borra.
    const r = await leerTodo(['clientes','ventas','encargos','mov_inventario','gastos','pagos_credito'].map(tk));
    clientes = r[0]||[]; ventas = r[1]||[]; encargos = r[2]||[]; movInv = r[3]||[]; gastos = r[4]||[]; pagosCredito = r[5]||[];
    descargarRespaldoCSV(true);
    respaldado = true;
    for(const col of ['ventas','encargos','mov_hielo','mov_botellones','gastos','pagos_credito','mov_inventario','clientes']){
      const { error } = await db.from('app_data').upsert({ key: tk(col), value: [], owner_id: TENANT_ID, updated_at: new Date().toISOString() });
      if(error) throw error;
    }
    clientes=[]; ventas=[]; encargos=[]; movHielo=[]; movBotellones=[]; gastos=[]; pagosCredito=[]; movInv=[];
    clienteSeleccionado = null;
    closeModal('modal-borrar');
    renderAll();
    showToast('Datos borrados. El respaldo quedó en tus descargas');
  }catch(e){
    console.error('Error borrando los datos', e);
    closeModal('modal-borrar');
    alert(respaldado
      ? 'Se cortó la conexión y el borrado quedó incompleto. El respaldo ya está en tus descargas. Vuelve a intentarlo.'
      : 'No se pudo conectar, así que no se borró nada. Intenta de nuevo.');
    location.reload();
  }finally{
    borrandoDatos = false;
    guardandoAhora = false;
    btn.textContent = 'Borrar todo';
  }
}

