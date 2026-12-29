// ---------- Cálculos ----------
// Un encargo son los botellones PROPIOS del cliente que quedaron en la planta
// esperando servicio. Ciclo: recibidos -> listos (ya llenos/desinfectados) -> entregados.
// Se cobra al entregar, nunca al recibir, para que un corte de luz no facture de más.
const SERVICIOS_ENCARGO = {
  recarga:              { label:'Recarga',                ops:['recarga'] },
  desinfeccion:         { label:'Desinfección',           ops:['desinfeccion'] },
  recarga_desinfeccion: { label:'Recarga + desinfección', ops:['recarga','desinfeccion'] }
};
function servicioEncargo(serv){ return SERVICIOS_ENCARGO[serv] || SERVICIOS_ENCARGO.recarga; }
function precioUsdEncargo(serv){ return servicioEncargo(serv).ops.reduce((t,op)=>t+(PRECIOS[op]||0),0); }
function precioBsEncargo(serv){ return precioUsdEncargo(serv)*(TASA_BCV||0); }
function encargoAbierto(e){ return e.entregados < e.cantidad; }
function porProcesarEncargo(e){ return Math.max(e.cantidad - e.listos, 0); }
function porEntregarEncargo(e){ return Math.max(e.listos - e.entregados, 0); }
function resumenEncargosCliente(clienteId){
  let porProcesar=0, porEntregar=0, recibidos=0, entregados=0;
  encargos.forEach(e=>{
    if(e.clienteId!==clienteId) return;
    recibidos += e.cantidad; entregados += e.entregados;
    porProcesar += porProcesarEncargo(e); porEntregar += porEntregarEncargo(e);
  });
  return {porProcesar, porEntregar, enPlanta: porProcesar+porEntregar, recibidos, entregados};
}
function totalesEncargos(){
  let porProcesar=0, porEntregar=0;
  const clientesCon = new Set();
  encargos.forEach(e=>{
    const a=porProcesarEncargo(e), b=porEntregarEncargo(e);
    porProcesar+=a; porEntregar+=b;
    if(a+b>0) clientesCon.add(e.clienteId);
  });
  return {porProcesar, porEntregar, enPlanta: porProcesar+porEntregar, clientes: clientesCon.size};
}
// Signo de cada tipo de movimiento. Se aceptan tambien los nombres viejos
// ('entrada_compra', 'produccion', 'ajuste', 'venta') para que los registros
// migrados sigan sumando y restando igual que antes.
const MOV_SUMA = ['entrada','entrada_compra','produccion','ajuste_mas','ajuste'];
function signoMov(tipo){ return MOV_SUMA.indexOf(tipo) >= 0 ? 1 : -1; }
const MOV_ETIQUETA = {
  entrada:'Entrada', entrada_compra:'Entrada (compra)', produccion:'Producci\u00f3n',
  ajuste_mas:'Ajuste (+)', ajuste:'Ajuste (+)', ajuste_menos:'Ajuste (\u2212)',
  salida_venta:'Salida por venta', venta:'Salida por venta', merma:'Merma'
};
function etiquetaMov(t){ return MOV_ETIQUETA[t] || t; }
function existencia(prodId){
  let e = 0;
  movInv.forEach(m=>{ if(m.prod===prodId) e += signoMov(m.tipo) * (Number(m.cantidad)||0); });
  return e;
}
function movimientosProducto(prodId){
  let ent=0, sal=0;
  movInv.forEach(m=>{
    if(m.prod!==prodId) return;
    const c = Number(m.cantidad)||0;
    if(signoMov(m.tipo) > 0) ent += c; else sal += c;
  });
  return {entradas:ent, salidas:sal, existencia:ent-sal};
}
function existenciaHielo(){ return existencia('hielo'); }
function existenciaBotellones(){
  // Suma de todos los envases nuevos, no solo del id historico.
  return productosConStock().filter(p=>p.cat==='botellon' || p.cat==='pote')
    .reduce((s,p)=>s+existencia(p.id), 0);
}
function ventasDeHoy(){ return ventas.filter(v=>diaDe(v)===hoyISO()); }
function ventasUltimos30(){
  const limite = Date.now()-30*24*60*60*1000;
  return ventas.filter(v=>new Date(v.fecha).getTime()>=limite);
}
function gastosDeHoy(){ return gastos.filter(g=>diaDe(g)===hoyISO()); }
function gastosUltimos30(){
  const limite = Date.now()-30*24*60*60*1000;
  return gastos.filter(g=>new Date(g.fecha).getTime()>=limite);
}
// "Ingresos" = valor de todo lo vendido (incluye crédito, aunque no se haya
// cobrado todavía). "Cobrado"/caja = dinero que realmente entró: ventas de
// contado + pagos de crédito recibidos. Son cosas distintas a propósito.
function cobrosDeHoy(){
  const contadoHoy = ventasDeHoy().filter(v=>v.pagada!==false).reduce((s,v)=>s+v.total,0);
  const pagosHoy = pagosCredito.filter(p=>diaDe(p)===hoyISO()).reduce((s,p)=>s+p.monto,0);
  return contadoHoy + pagosHoy;
}
function cobrosUltimos30(){
  const limite = Date.now()-30*24*60*60*1000;
  const contadoMes = ventasUltimos30().filter(v=>v.pagada!==false).reduce((s,v)=>s+v.total,0);
  const pagosMes = pagosCredito.filter(p=>new Date(p.fecha).getTime()>=limite).reduce((s,p)=>s+p.monto,0);
  return contadoMes + pagosMes;
}

