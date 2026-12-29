// ---------- Estado en memoria (respaldado por Supabase) ----------
let clientes=[], ventas=[], encargos=[], movHielo=[], movBotellones=[], gastos=[], pagosCredito=[];
let movInv=[];      // bitacora unificada de inventario (con fecha y hora)
let catalogo=[];    // catalogo editable de productos y servicios
let clienteSeleccionado=null, posOperacion=null, posEsCredito=false, clienteEditando=null;
let adminUnlocked=false, adminPin='1234', vistaPendiente=null, accionPendiente=null;
const VISTAS_PROTEGIDAS=['inventario','admin'];

const PRECIOS_DEFAULT = { botellon_nuevo: 0.15, recarga: 0.10, hielo: 0.02, desinfeccion: 0.25 };
let PRECIOS = Object.assign({}, PRECIOS_DEFAULT);

// ---------- Catalogo de productos y servicios ----------
// Todo lo que se vende vive aqui: el punto de venta, los precios, el inventario
// y los reportes se arman a partir de esta lista, asi que agregar un producto
// nuevo NO requiere tocar codigo, se hace desde Administrador.
//   stock:true  -> producto fisico, se descuenta del inventario al venderlo
//   stock:false -> servicio, no tiene existencia
// Los ids 'botellon_nuevo', 'recarga', 'hielo' y 'desinfeccion' son historicos:
// las ventas viejas los referencian, por eso no se renombran ni se borran.
const CAT_LABELS = { servicio:'Servicios', botellon:'Botellones', pote:'Potes', accesorio:'Accesorios', hielo:'Hielo' };
const CAT_ORDEN  = ['servicio','botellon','pote','accesorio','hielo'];
const CATALOGO_DEFAULT = [
  {id:'recarga',              nombre:'Recarga',                        icono:'\u267b', cat:'servicio',  precio:0.10, stock:false, activo:true},
  {id:'desinfeccion',         nombre:'Desinfecci\u00f3n',                  icono:'\ud83e\uddfc', cat:'servicio',  precio:0.25, stock:false, activo:true},
  {id:'botellon_nuevo',       nombre:'Botell\u00f3n nuevo (general)',       icono:'\ud83d\udca7', cat:'botellon',  precio:0.15, stock:true,  activo:true},
  {id:'bot_12_nuevo',         nombre:'Botell\u00f3n nuevo 12 litro',        icono:'\ud83d\udca7', cat:'botellon',  precio:0,    stock:true,  activo:true},
  {id:'bot_12_boca_ancha',    nombre:'Botell\u00f3n nuevo 12 L boca ancha', icono:'\ud83e\uded9', cat:'botellon',  precio:0,    stock:true,  activo:true},
  {id:'bot_12_llave',         nombre:'Botell\u00f3n nuevo 12 L con llave',  icono:'\ud83d\udeb0', cat:'botellon',  precio:0,    stock:true,  activo:true},
  {id:'bot_18_asa_llave',     nombre:'Botell\u00f3n nuevo asa 18 con llave',icono:'\ud83d\udeb0', cat:'botellon',  precio:0,    stock:true,  activo:true},
  {id:'bot_18_asa',           nombre:'Botell\u00f3n nuevo asa 18',          icono:'\ud83e\uddf4', cat:'botellon',  precio:0,    stock:true,  activo:true},
  {id:'bot_tradicional_llave',nombre:'Botell\u00f3n tradicional con llave', icono:'\ud83d\udeb0', cat:'botellon',  precio:0,    stock:true,  activo:true},
  {id:'pote_5',               nombre:'Pote 5 litro nuevo',             icono:'\ud83e\udea3', cat:'pote',      precio:0,    stock:true,  activo:true},
  {id:'pote_15',              nombre:'Pote 1.5 litro nuevo',           icono:'\ud83e\udd64', cat:'pote',      precio:0,    stock:true,  activo:true},
  {id:'embudos',              nombre:'Embudos',                        icono:'\ud83d\udd3b', cat:'accesorio', precio:0,    stock:true,  activo:true},
  {id:'tapas',                nombre:'Tapas',                          icono:'\ud83d\udd35', cat:'accesorio', precio:0,    stock:true,  activo:true},
  {id:'agarraderos',          nombre:'Agarraderos para botell\u00f3n',     icono:'\ud83e\uddf7', cat:'accesorio', precio:0,    stock:true,  activo:true},
  {id:'hielo',                nombre:'Hielo (bolsa)',                  icono:'\u2744', cat:'hielo',     precio:0.02, stock:true,  activo:true}
];
function catalogoPorDefecto(){ return CATALOGO_DEFAULT.map(p=>Object.assign({}, p)); }
function producto(id){ return catalogo.find(p=>p.id===id) || null; }
function nombreProducto(id){ const p=producto(id); return p ? p.nombre : id; }
function productosOrdenados(){
  return [...catalogo].sort((a,b)=>{
    const ca = CAT_ORDEN.indexOf(a.cat), cb = CAT_ORDEN.indexOf(b.cat);
    if(ca !== cb) return (ca<0?99:ca) - (cb<0?99:cb);
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}
function productosActivos(){ return productosOrdenados().filter(p=>p.activo!==false); }
function productosConStock(){ return productosOrdenados().filter(p=>p.stock); }
// PRECIOS se mantiene como mapa id->precio USD para no romper el resto del codigo
function sincronizarPrecios(){
  PRECIOS = {};
  catalogo.forEach(p=>{ PRECIOS[p.id] = Number(p.precio)||0; });
  Object.keys(PRECIOS_DEFAULT).forEach(k=>{ if(PRECIOS[k]===undefined) PRECIOS[k]=PRECIOS_DEFAULT[k]; });
}
// Fusiona el catalogo guardado con el de fabrica: si en una version futura se
// agregan productos base, aparecen solos sin pisar lo que el negocio edito.
function fusionarCatalogo(guardado){
  const base = catalogoPorDefecto();
  if(!Array.isArray(guardado) || !guardado.length) return base;
  const salida = guardado.map(p=>Object.assign({}, p));
  const ids = new Set(salida.map(p=>p.id));
  base.forEach(p=>{ if(!ids.has(p.id)) salida.push(p); });
  return salida;
}
let TASA_BCV = null;
let TASA_BCV_ES_MANUAL = false; // true si el negocio la escribió a mano (no vino de la API)
let TASA_BCV_FECHA = null;      // 'YYYY-MM-DD' del día al que corresponde TASA_BCV
let NOMBRE_NEGOCIO = '';

function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }

