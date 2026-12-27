/* ═══ QUÉ VE CADA SESIÓN (alcance) ═══════════════════════════════════════════════════════════════
   26-nov-2026: getAll, getStates, list y get devolvían TODOS los proyectos a cualquier sesión, también a la de un
   propietario: quien entraba a su portal recibía en la red los datos de los demás propietarios. Ahora una sola función,
   alcance_, decide qué ve cada quien, y TODA acción que lee o escribe datos de proyectos pasa por ella (route en Código.js
   y documentos.js). Se filtra aquí, en el servidor, nunca solo en la página.
   · Equipo (cualquier permiso de Grow que no sea de propietario) y la llave del robot: todo, como antes.
   · Propietario: solo SUS proyectos (02_DUENOS por su correo → dueno_id; el proyecto lo dice 01_PROYECTOS o su estado) y
     solo las hojas que su portal usa, filtradas a esos proyectos. Lo que no está en ALC_REGLAS_ no le llega (negado por
     defecto). Escribe solo en su proyecto.
   · Sin sesión o sin permiso en Grow: nada. */
var ALC_DUENO_RE_ = /propiet|dueno|dueño|owner|socio/;

/* La única puerta: { todo, rol: 'robot' | 'equipo' | 'dueno' | '', admin, email, duenoIds, pids }. */
function alcance_(p, ses) {
  if (esRobot_(p)) return { todo: true, rol: 'robot', admin: true, email: 'robot', duenoIds: [], pids: [] };
  if (!ses || !ses.email) return { todo: false, rol: '', admin: false, email: '', duenoIds: [], pids: [] };
  var r = String((ses.apps && ses.apps.grow) || '').toLowerCase(), email = String(ses.email).trim().toLowerCase();
  if (ALC_DUENO_RE_.test(r)) {
    /* Sus proyectos, guardados 2 min por correo: el portal pregunta cada 12 s y no hace falta leer tres hojas cada vez. */
    var c = null, k = 'alc_' + email.replace(/[^a-z0-9]/g, '_').slice(0, 200), hit = null;
    try { c = CacheService.getScriptCache(); hit = c.get(k); } catch (e) {}
    if (hit) { try { var h = JSON.parse(hit); return { todo: false, rol: 'dueno', admin: false, email: email, duenoIds: h.ids, pids: h.pids }; } catch (e) {} }
    var ids = alcDuenoIds_(email), pids = alcProyectosDe_(ids);
    try { if (c) c.put(k, JSON.stringify({ ids: ids, pids: pids }), 120); } catch (e) {}
    return { todo: false, rol: 'dueno', admin: false, email: email, duenoIds: ids, pids: pids };
  }
  if (r) return { todo: true, rol: 'equipo', admin: /admin/.test(r), email: email, duenoIds: [], pids: [] };
  return { todo: false, rol: '', admin: false, email: email, duenoIds: [], pids: [] };
}
function alcDuenoIds_(email) {
  return readAll_('02_DUENOS').filter(function (d) { return String(d.email || '').trim().toLowerCase() === email; })
    .map(function (d) { return String(d.dueno_id); });
}
function alcProyectosDe_(ids) {
  var out = {};
  if (!ids.length) return [];
  readAll_('01_PROYECTOS').forEach(function (r) { if (ids.indexOf(String(r.dueno_id || '')) >= 0) out[String(r.proyecto_id)] = 1; });
  (getStates('', null).estados || []).forEach(function (e) {
    if (String(e.proyecto_id).indexOf('DATOS-') === 0) return;
    var j = null; try { j = JSON.parse(String(e.json || 'null').replace(/^~/, '')); } catch (x) {}
    if (j && j.duenoId && ids.indexOf(String(j.duenoId)) >= 0) out[String(e.proyecto_id)] = 1;
  });
  return Object.keys(out);
}

/* Hojas que ve un propietario y cómo se filtran. Cualquier otra hoja (contactos, proveedores, catálogo, plantillas,
   usuarios del equipo, enlaces…) le llega vacía. */
var ALC_REGLAS_ = {
  '01_PROYECTOS': 'proyecto', '03_EMBUDO_EVENTOS': 'proyecto', '04_REUNIONES': 'proyecto', '05_VISITAS': 'proyecto',
  '06_ANTEPROYECTO': 'proyecto', '08_PRESUPUESTOS': 'proyecto', '11_FACTURA_ASIGNACIONES': 'proyecto', '13_CONTRATOS': 'proyecto',
  '15_CHECKLIST': 'proyecto', '16_REVISION_POSTLANZAMIENTO': 'proyecto', '18_TAREAS': 'proyecto', '21_MILESTONES': 'proyecto',
  '23_RECEPCIONES': 'proyecto', '24_CORREOS': 'proyecto', '26_UNIDADES': 'proyecto', '27_FASES': 'proyecto',
  '28_PRESUPUESTOS_FASE': 'proyecto', '29_VISITA_UNIDAD': 'proyecto', '30_FOTOS': 'proyecto', '31_ESTADO_PROYECTO': 'proyecto',
  '02_DUENOS': ['dueno_id', null],
  /* Las cuentas de Spacio AM para depositar: las ve todo propietario (no son datos de otro dueño); solo las activas. */
  '41_CUENTAS': 'todos',
  '09_PRESUPUESTO_ITEMS': ['presupuesto_id', '08_PRESUPUESTOS', 'presupuesto_id'],
  '10_FACTURAS': ['factura_id', '11_FACTURA_ASIGNACIONES', 'factura_id'],
  '14_FIRMAS': ['contrato_id', '13_CONTRATOS', 'contrato_id'],
  '19_SUBTAREAS': ['tarea_id', '18_TAREAS', 'tarea_id'],
  '20_TAREA_COMENTARIOS': ['tarea_id', '18_TAREAS', 'tarea_id']
};
function alcEsSuyo_(alc, pid) { pid = String(pid || ''); return pid.indexOf('DATOS-') !== 0 && alc.pids.indexOf(pid) >= 0; }

/* Filas de una hoja que puede ver esta sesión. leer(nombre) da las filas de otra hoja (para las que dependen de otra). */
function alcFilas_(alc, nombre, filas, leer) {
  if (alc.todo) return filas;
  if (alc.rol !== 'dueno') return [];
  var regla = ALC_REGLAS_[nombre];
  if (!regla) return [];
  if (regla === 'todos') return (filas || []).filter(function (f) { return String(f.activa) !== 'false' && f.activa !== false; });
  if (regla === 'proyecto') return (filas || []).filter(function (f) { return alcEsSuyo_(alc, f.proyecto_id); });
  if (regla[1] === null) return (filas || []).filter(function (f) { return alc.duenoIds.indexOf(String(f[regla[0]])) >= 0; });
  var ok = {};
  alcFilas_(alc, regla[1], leer(regla[1]) || [], leer).forEach(function (f) { ok[String(f[regla[2]])] = 1; });
  return (filas || []).filter(function (f) { return ok[String(f[regla[0]])]; });
}
/* getAll filtrado: cada hoja con su regla. */
function alcTodo_(alc, todo) {
  if (alc.todo) return todo;
  var out = {}, leer = function (n) { return todo[n] || []; };
  Object.keys(todo || {}).forEach(function (n) { out[n] = alcFilas_(alc, n, todo[n], leer); });
  return out;
}
/* getStates filtrado (31_ESTADO_PROYECTO). */
function alcEstados_(alc, r) {
  if (alc.todo) return r;
  return { estados: ((r && r.estados) || []).filter(function (e) { return alc.rol === 'dueno' && alcEsSuyo_(alc, e.proyecto_id); }), ahora: r && r.ahora };
}

/* Lo que el portal cambia en 01_PROYECTOS: la etapa, al firmar. Una columna más en su pantalla se agrega aquí. */
var ALC_COLS_PROYECTO_ = ['etapa'];
/* Lo que manda al firmar (persistirFirma en la página). Los valores los pone alcPreparar_. */
var ALC_COLS_FIRMA_ = { '13_CONTRATOS': ['proyecto_id', 'estado', 'fecha_firma'], '14_FIRMAS': ['contrato_id', 'nombre', 'rol', 'correo', 'metodo', 'firma_url', 'fecha_hora'] };
/* Lo que un propietario guarda de su proyecto: lo que su portal de verdad cambia, y todo lo demás queda como estaba.
   · brief: su «cómo lo sueñas» (texto, fotos ya subidas, cuándo lo envió).
   · anteproyecto: en cada espacio, su comentario y la opción que elige.
   · presupuesto que está viendo: de «enviado» a «aprobado», y los depósitos que agrega. Los ítems, los precios y los depósitos
     que ya estaban no cambian; la fecha la pone el servidor.
   · contrato: su firma. Las de otros propietarios quedan como estaban; la contrafirma de Spacio AM es automática cuando ya
     firmaron todos, igual que en la página (contratoConsolidado).
   Algo nuevo en su pantalla se agrega aquí. Si el proyecto aún no tiene estado, se parte de su fila en 01_PROYECTOS: lo que
   falte lo sigue armando la página con las hojas. */
var ALC_FIJAS_ = { id: 'proyecto_id', nombre: 'nombre', edificio: 'edificio', apto: 'apartamento', duenoId: 'dueno_id' };
function alcEstadoJson_(e) {
  var j = null; try { j = JSON.parse(String((e && e.json) || 'null').replace(/^~/, '')); } catch (x) {}
  return j && typeof j === 'object' ? j : null;
}
function alcEstadoConservado_(alc, pid, json) {
  var j = null; try { j = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) {}
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('El proyecto llegó incompleto. Recarga la página.');
  var est = (getStates('', [String(pid)]).estados || [])[0], o = alcEstadoJson_(est);
  if (est && !o) throw new Error('No pudimos leer el proyecto. Escríbele a Spacio AM.');   // no se escribe encima de algo que no se entiende
  if (!o) {
    var fila = readAll_('01_PROYECTOS').filter(function (r) { return String(r.proyecto_id) === String(pid); })[0] || {};
    o = {}; Object.keys(ALC_FIJAS_).forEach(function (k) { if (fila[ALC_FIJAS_[k]] !== undefined) o[k] = fila[ALC_FIJAS_[k]]; });
  }
  if (j.brief && typeof j.brief === 'object') o.brief = alcBrief_(o.brief, j.brief);
  alcEspacios_(o.anteproyecto, j.anteproyecto);
  alcPresupuesto_(o, j);
  alcFirmar_(o, j.contrato, alc.email);
  o._mod = Date.now();
  return JSON.stringify(o);
}
function alcBrief_(antes, b) {
  var o = Object.assign({}, antes);
  if (typeof b.texto === 'string') o.texto = b.texto.slice(0, 20000);
  var ya = (antes && antes.fotos) || [];   // las nuevas, solo de Drive (así las devuelve uploadFile); las que ya estaban se quedan
  if (Array.isArray(b.fotos)) o.fotos = b.fotos.filter(function (u) { return typeof u === 'string' && (ya.indexOf(u) >= 0 || /^https:\/\/drive\.google\.com\/[\w\/?=&-]+$/.test(u)); }).slice(0, 200);
  ['enviado', 'actualizado'].forEach(function (k) { if (/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(String(b[k] || ''))) o[k] = b[k]; });
  return o;
}
function alcEspacios_(antes, llega) {
  var suyos = (llega && llega.espacios) || [];
  if (!antes || !Array.isArray(antes.espacios) || !Array.isArray(suyos)) return;
  antes.espacios.forEach(function (e, i) {
    var n = suyos[i]; if (!e || !n || n.nombre !== e.nombre) return;
    if (typeof n.comentario === 'string') e.comentario = n.comentario.slice(0, 5000);
    if ([1, 2, 3, 4].indexOf(n.favoritaAdmin) >= 0) e.favoritaAdmin = n.favoritaAdmin;
  });
}
var ALC_DEPOSITOS_ = 20;
/* El id del archivo en una dirección de Drive como las que da uploadFile; '' si no es una de ellas. */
function alcArchivo_(url) { return (String(url || '').match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|(?:thumbnail|uc|open)\?id=)([\w-]+)(?:\/(?:view|preview)?|&sz=w\d+)?$/) || [])[1] || ''; }
/* La página guarda el presupuesto activo dos veces (presupuesto y presupuestos[presIdx], ver normalizarPres): aquí también. */
function alcPresupuesto_(o, j) {
  var lista = Array.isArray(o.presupuestos) && o.presupuestos.length ? o.presupuestos : null;
  var i = lista ? Math.min(Math.max(Number(o.presIdx) || 0, 0), lista.length - 1) : -1, p = lista ? lista[i] : o.presupuesto, n = j.presupuesto;
  if (!p || !n || typeof n !== 'object' || (p.id && n.id !== p.id)) return;
  if (p.estado === 'enviado' && n.estado === 'aprobado') p.estado = 'aprobado';
  /* Un depósito entra con su comprobante ya guardado (la dirección que dio uploadFile) y se reconoce por el archivo, sea cual sea la forma
     de la dirección; los de antes, que no la tienen, por su nombre y su monto. Nunca por la fecha: la página conserva la suya hasta recargar. Hasta 20 por presupuesto. */
  var clave = function (d) { return d && d.url ? alcArchivo_(d.url) || String(d.url) : String((d && d.comprobante) || '') + '|' + Number(d && d.monto); }, hay = {};
  (p.depositos || []).forEach(function (d) { hay[clave(d)] = 1; });
  (Array.isArray(n.depositos) ? n.depositos : []).forEach(function (d) {
    if (!d || hay[clave(d)] || (p.depositos || []).length >= ALC_DEPOSITOS_) return;
    if (typeof d.monto !== 'number' || !(d.monto > 0) || !isFinite(d.monto) || typeof d.comprobante !== 'string' || !/^comprobante-\d{1,4}\.(pdf|jpg|png|webp|heic)$/.test(d.comprobante)) return;
    if (typeof d.url !== 'string' || !alcArchivo_(d.url)) return;
    hay[clave(d)] = 1;
    (p.depositos = p.depositos || []).push({ fecha: hoyEtapa_(), monto: d.monto, comprobante: d.comprobante, url: d.url, verificado: false });   // lo verifica el equipo
  });
  if (lista) o.presupuesto = p;
}
/* Quién firma por Spacio AM, igual que en la página (esSpacioAM): el nombre exacto o un correo de la empresa. El rol no lo dice. */
function alcEsSpacio_(f) { return String(f.nombre || '').trim().replace(/\s+/g, ' ').toLowerCase() === 'spacio am' || /@spacioam\.com$/i.test(String(f.correo || '').trim()); }
function alcPropietarios_(firmantes) { return (firmantes || []).filter(function (f) { return f && !alcEsSpacio_(f); }); }
/* Los firmantes que son quien tiene la sesión: los que llevan su correo (pueden ser dos con el mismo) o, si hay un solo propietario, ese.
   Con varios y sin su correo, ninguno: no se adivina, y alcContarFirmas_ lo suma a por_revisar. */
function alcMisFirmas_(firmantes, email) {
  var otros = firmantes.map(function (f, i) { return i; }).filter(function (i) { return !alcEsSpacio_(firmantes[i] || {}); });
  var mias = otros.filter(function (i) { return alcCorreo_(firmantes[i].correo) === email; });
  return mias.length ? mias : otros.length === 1 ? otros : [];
}
function alcCorreo_(c) { return String(c || '').trim().toLowerCase(); }
/* ¿Ya firmaron todos los propietarios? Sin ningún propietario, no. */
function alcFirmaronTodos_(firmantes) { var d = alcPropietarios_(firmantes); return d.length > 0 && d.every(function (f) { return !!f.firmado; }); }
/* A quién corresponde la próxima fila de 14_FIRMAS de esta sesión en ese contrato: sus firmas ya puestas, en orden, una fila por cada
   una (dos propietarios con el mismo correo dejan dos). null: no ha firmado. */
function alcFirmaPorAnotar_(firmantes, email, contratoId) {
  var puestas = alcMisFirmas_(firmantes, email).filter(function (i) { return firmantes[i].firmado; });
  var filas = puestas.length > 1 ? readAll_('14_FIRMAS').filter(function (x) { return String(x.contrato_id) === String(contratoId) && alcCorreo_(x.correo) === email; }).length : 0;
  return puestas.length ? firmantes[puestas[Math.min(filas, puestas.length - 1)]] : null;
}
/* Se firma lo que el equipo ya mandó: «enviado» (lo pone el equipo) o «pendiente». Si la página trae una firma nueva y no puede
   quedar, es un error y no se guarda nada: así la página nunca dice que quedó. */
var ALC_FIRMABLE_ = { enviado: 1, pendiente: 1 };
function alcFirmar_(o, n, email) {
  var c = o.contrato, fs = (c && c.firmantes) || [], nf = (n && n.firmantes) || [];
  if (!fs.length || !n || c.estado === 'firmado') return;
  var mias = alcMisFirmas_(fs, email), nueva = function (f, k) { return !alcEsSpacio_(f) && !f.firmado && !!(nf[k] || {}).firmado; };
  if (mias.length ? !mias.some(function (i) { return nueva(fs[i], i); }) : !fs.some(nueva)) return;
  if (!mias.length) throw new Error('Tu firma no quedó: no encontramos tu nombre entre los firmantes. Escríbele a Spacio AM.');
  if (!ALC_FIRMABLE_[c.estado]) throw new Error('Tu firma no quedó: este contrato no está listo para firmar. Escríbele a Spacio AM.');
  mias.forEach(function (i) { if (nueva(fs[i], i)) fs[i].firmado = true; });
  if (!alcFirmaronTodos_(fs)) return;
  fs.forEach(function (f) { f.firmado = true; });
  c.estado = 'firmado'; c.fechaFirma = hoyEtapa_(); c.pdf = c.pdf || 'contrato-' + o.id + '.pdf';
}

/* Una ruta como la recorre uploadFile (Código.js): sin partes vacías ni espacios de más. */
function alcRuta_(ruta) { return String(ruta || '').split('/').map(function (x) { return x.trim(); }).filter(Boolean).join('/'); }
/* Las carpetas donde sube el portal: la firma del contrato y las fotos de «cómo lo sueñas» de cada proyecto suyo. */
function alcCarpetas_(alc) {
  var out = [], t = function (v) { return v === undefined || v === null ? '' : String(v); };
  if (!alc.pids.length) return out;
  var suma = function (pid, e, a, n) {
    out.push(alcRuta_('Propiedades/' + t(e) + '/' + t(a) + '/04 Contrato'), alcRuta_('Propiedades/' + t(e) + '/' + t(a) + '/' + CARPETA_COMPROBANTES_), alcRuta_('Visitas/' + (t(e) || t(n) || pid) + '/General'));
  };
  readAll_('01_PROYECTOS').forEach(function (f) { if (alcEsSuyo_(alc, f.proyecto_id)) suma(String(f.proyecto_id), f.edificio, f.apartamento, f.nombre); });
  (getStates('', alc.pids).estados || []).forEach(function (s) {
    var j = alcEstadoJson_(s); if (j && alcEsSuyo_(alc, s.proyecto_id)) suma(String(s.proyecto_id), j.edificio, j.apto, j.nombre);
  });
  return out;
}

/* Escrituras de un propietario: solo lo que su portal hace, y solo en su proyecto. null = puede; si no, el motivo. */
function alcPuedeEscribir_(alc, p) {
  if (alc.todo) return null;
  if (alc.rol !== 'dueno') return 'Sin permiso en Grow.';
  var a = String(p.action || ''), hoja = String(p.sheet || ''), d = p.data || {};
  if (a === 'saveState') return alcEsSuyo_(alc, p.proyecto_id) ? null : 'Ese proyecto no es tuyo.';
  if (a === 'notify' || a === 'enviarCorreo') {   // el aviso al equipo (por ejemplo, «cómo lo sueñas»)
    var to = Array.isArray(p.to) ? p.to : String(p.to || '').split(/[,;\s]+/);
    return to.filter(Boolean).every(function (t) { return String(t).trim().toLowerCase() === 'hola@spacioam.com'; }) ? null : 'Solo puedes escribirle a Spacio AM.';
  }
  if (a === 'uploadFile') return alcCarpetas_(alc).indexOf(alcRuta_(p.subfolder)) >= 0 ? null : 'Solo puedes subir archivos a las carpetas de tu proyecto.';
  if (a === 'update' && hoja === '01_PROYECTOS') {
    if (!alcEsSuyo_(alc, p.id)) return 'Ese proyecto no es tuyo.';
    return Object.keys(d).every(function (c) { return ALC_COLS_PROYECTO_.indexOf(c) >= 0; }) ? null : 'Ese dato lo cambia el equipo de Spacio AM.';
  }
  if (ALC_COLS_FIRMA_[hoja] && !Object.keys(d).every(function (c) { return ALC_COLS_FIRMA_[hoja].indexOf(c) >= 0; })) return 'Ese dato lo cambia el equipo de Spacio AM.';
  if (hoja === '13_CONTRATOS' && d.estado != null && d.estado !== 'Firmado') return 'Ese dato lo cambia el equipo de Spacio AM.';
  if (a === 'create' && hoja === '13_CONTRATOS') return !alcEsSuyo_(alc, d.proyecto_id) ? 'Ese proyecto no es tuyo.' : alcPropietarios_(alcFirmantes_(d.proyecto_id)).length ? null : 'Ese contrato todavía no tiene firmantes. Escríbele a Spacio AM.';
  if (a === 'update' && hoja === '13_CONTRATOS') {
    var c = alcContrato_(alc, p.id);
    return c && (d.proyecto_id == null || String(d.proyecto_id) === String(c.proyecto_id)) ? null : 'Ese contrato no es tuyo.';
  }
  if (a === 'create' && hoja === '14_FIRMAS') {
    var k = alcContrato_(alc, d.contrato_id); if (!k) return 'Ese contrato no es tuyo.';
    /* primero queda en el proyecto (alcFirmar_); esta fila es su constancia */
    return alcFirmaPorAnotar_(alcFirmantes_(k.proyecto_id), alc.email, d.contrato_id) ? null : 'No encontramos tu firma en ese contrato. Escríbele a Spacio AM.';
  }
  return 'Esa acción es solo para el equipo de Spacio AM.';
}
function alcContrato_(alc, id) {
  return alcFilas_(alc, '13_CONTRATOS', readAll_('13_CONTRATOS'), readAll_).filter(function (x) { return String(x.contrato_id) === String(id); })[0] || null;
}
function alcFirmantes_(pid) { var o = alcEstadoJson_((getStates('', [String(pid)]).estados || [])[0]); return (o && o.contrato && o.contrato.firmantes) || []; }
/* Con el permiso ya revisado: lo que se escribe en las hojas cuando un propietario firma. De quién es la firma sale del contrato;
   el correo, siempre de la sesión que firmó (si no es el del contrato, alcContarFirmas_ lo cuenta); las fechas y la etapa, del servidor. */
function alcPreparar_(alc, p) {
  if (alc.rol !== 'dueno' || (p.action !== 'create' && p.action !== 'update')) return p.data;
  var d = p.data || {}, hoja = String(p.sheet || '');
  if (hoja === '01_PROYECTOS') { var o = alcEstadoJson_((getStates('', [String(p.id)]).estados || [])[0]); return o && o.etapa ? { etapa: o.etapa } : {}; }
  if (hoja === '13_CONTRATOS') {
    var c = p.action === 'update' ? alcContrato_(alc, p.id) : null, fs = alcFirmantes_(c ? c.proyecto_id : d.proyecto_id), base = c ? {} : { proyecto_id: d.proyecto_id };
    if (d.estado !== 'Firmado' || (c && (c.estado === 'Firmado' || c.estado === 'Anulado'))) return base;
    var todos = alcFirmaronTodos_(fs);
    return Object.assign(base, todos ? { estado: 'Firmado', fecha_firma: hoyEtapa_() } : c ? {} : { estado: 'Enviado a firma' });
  }
  if (hoja === '14_FIRMAS') {
    var f = alcFirmaPorAnotar_(alcFirmantes_(alcContrato_(alc, d.contrato_id).proyecto_id), alc.email, d.contrato_id) || {};
    var yo = f.nombre ? {} : readAll_('02_DUENOS').filter(function (x) { return alc.duenoIds.indexOf(String(x.dueno_id)) >= 0; })[0] || {};
    return { contrato_id: d.contrato_id, nombre: f.nombre || yo.nombre || '', rol: f.rol || 'Propietario', correo: alc.email, metodo: d.metodo === 'imagen' ? 'imagen' : 'texto',
      firma_url: /^https:\/\/drive\.google\.com\/[\w\/?=&-]+$/.test(String(d.firma_url || '')) ? d.firma_url : '', fecha_hora: new Date().toISOString() };
  }
  return p.data;
}
/* Cuántos contratos en firma hay («enviado», «pendiente» o «leído») y a cuántos conviene mirarles los firmantes (solo cifras).
   por_revisar cuenta una vez cada contrato en firma donde:
   · alguien que antes contaba como Spacio AM por parecido («administrador», «host») ahora cuenta como propietario y falta su firma;
   · hay varios propietarios y alguno que no ha firmado está sin correo: así nadie puede firmar por él en su portal;
   · hay un solo propietario y su correo no es el de la cuenta del proyecto (también sale aparte en otro_correo).
   firmado_otro_correo: contratos con una firma guardada desde un correo que el contrato no trae. */
function alcContarFirmas_() {
  var r = { en_firma: 0, por_revisar: 0, dos_propietarios: 0, sin_firmantes: 0, otro_correo: 0, firmado_otro_correo: 0 };
  var cuentas = {}, dueno = {}, firmas = {}, contratos = {};
  readAll_('02_DUENOS').forEach(function (d) { cuentas[String(d.dueno_id)] = alcCorreo_(d.email); });
  readAll_('01_PROYECTOS').forEach(function (p) { dueno[String(p.proyecto_id)] = String(p.dueno_id || ''); });
  readAll_('13_CONTRATOS').forEach(function (c) { contratos[String(c.contrato_id)] = String(c.proyecto_id); });
  readAll_('14_FIRMAS').forEach(function (f) { var pid = contratos[String(f.contrato_id)], q = alcCorreo_(f.correo); if (pid && q && !/@spacioam\.com$/.test(q)) (firmas[pid] = firmas[pid] || []).push(q); });
  (getStates('', []).estados || []).forEach(function (e) {
    var pid = String(e.proyecto_id), j = pid.indexOf('DATOS-') === 0 ? null : alcEstadoJson_(e), c = j && j.contrato; if (!c) return;
    var otros = alcPropietarios_(c.firmantes), correos = otros.map(function (f) { return alcCorreo_(f.correo); });
    if (correos.some(Boolean) && (firmas[pid] || []).some(function (q) { return correos.indexOf(q) < 0; })) r.firmado_otro_correo++;
    if (!ALC_FIRMABLE_[c.estado] && !/^le[ií]do$/i.test(String(c.estado || ''))) return;
    var cuenta = cuentas[String(j.duenoId || dueno[pid] || '')], otro = otros.length === 1 && !!correos[0] && !!cuenta && correos[0] !== cuenta;
    r.en_firma++; if (!otros.length) r.sin_firmantes++; if (otros.length > 1) r.dos_propietarios++; if (otro) r.otro_correo++;
    if (otro || (otros.length > 1 && otros.some(function (f, i) { return !f.firmado && !correos[i]; })) ||
      otros.some(function (f) { return /spacio|host|administrador/i.test((f.rol || '') + ' ' + (f.nombre || '')); })) r.por_revisar++;
  });
  return r;
}
