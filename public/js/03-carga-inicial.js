// ---------- Carga y guardado ----------
async function loadAll(){
  document.getElementById('main').style.opacity='0.5';
  try{
    const keys=['clientes','ventas','encargos','mov_hielo','mov_botellones','gastos','precios','admin_pin','pagos_credito','nombre_negocio','catalogo','mov_inventario'].map(tk);
    const results=await Promise.all(keys.map(k=>safeGet(k)));
    clientes = results[0] || seedClientes();
    ventas = results[1] || [];
    encargos = results[2] || [];
    movHielo = results[3] || [];
    movBotellones = results[4] || [];
    gastos = results[5] || [];
    adminPin = results[7] || '1234';
    pagosCredito = results[8] || [];
    NOMBRE_NEGOCIO = results[9] || '';

    // Catalogo: si el negocio ya tenia precios guardados, se respetan.
    catalogo = fusionarCatalogo(results[10]);
    if(!results[10] && results[6]){
      catalogo.forEach(p=>{ if(results[6][p.id] !== undefined) p.precio = Number(results[6][p.id])||0; });
    }
    sincronizarPrecios();
    if(!results[10]) await save(tk('catalogo'), catalogo);

    // Inventario unificado: se migra una sola vez desde las listas viejas de
    // botellones y hielo, conservando sus fechas. Despues solo se usa esta.
    if(results[11]){
      movInv = results[11];
    }else{
      movInv = [];
      (results[4]||[]).forEach(m=>movInv.push(Object.assign({}, m, {prod:'botellon_nuevo', migrado:true})));
      (results[3]||[]).forEach(m=>movInv.push(Object.assign({}, m, {prod:'hielo', migrado:true})));
      movInv.sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));
      await save(tk('mov_inventario'), movInv);
    }

    if(!results[0]) await save(tk('clientes'), clientes);
    // 'precios' se sigue guardando solo como respaldo compatible; el catalogo
    // es la fuente de verdad. Se reescribe unicamente si quedo desfasado, para
    // no gastar datos en cada apertura de la app.
    if(JSON.stringify(results[6]||{}) !== JSON.stringify(PRECIOS)) await save(tk('precios'), PRECIOS);
    if(!results[7]) await save(tk('admin_pin'), adminPin);
  }catch(e){
    console.error('Error cargando datos', e);
    showToast('No se pudieron cargar los datos guardados');
  }
  document.getElementById('main').style.opacity='1';
  renderAll();
}

