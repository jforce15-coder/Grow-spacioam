/* Prueba de «qué ve cada sesión» (apps-script/alcance.js), pasando por route() de Código.js con dobles: sin Sheets ni red.
   26-nov-2026: getAll, getStates, list y get devolvían todos los proyectos a cualquier sesión, también a la de un
   propietario (en la red veía los datos de los demás). Lo que tiene que cumplirse siempre:
   1. Un propietario con 1 proyecto recibe solo ese, en getAll, getStates, list y get; nada de contactos, proveedores,
      equipo, catálogo ni plantillas; ni los datos del cliente (DATOS-…) de nadie.
   2. Sin sesión (o con una sesión sin permiso en Grow) no recibe nada.
   3. El administrador, un técnico y la llave del robot reciben todo, como antes.
   4. El propietario solo escribe en lo suyo: su estado, su contrato y su firma, y el aviso a hola@. Nada de importSheet,
      verDoc ni diag. El formulario público de «datos del cliente» sigue pasando.
   node .github/alcance.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const ROBOT = 'llave-del-robot';
const crypto = require('crypto');
const igual = (a, b) => { const o = x => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((r, k) => { r[k] = o(x[k]); return r; }, {}) : Array.isArray(x) ? x.map(o) : x; return JSON.stringify(o(a)) === JSON.stringify(o(b)); };

const SESIONES = {
  admin: { email: 'admin@spacioam.com', apps: { grow: 'admin_principal' } },
  tecnico: { email: 'tec@spacioam.com', apps: { grow: 'tecnico' } },
  uno: { email: 'uno@ejemplo.com', apps: { grow: 'dueno' } },
  sinGrow: { email: 'otro@ejemplo.com', apps: { hub: 'admin' } },
};
function datos() {
  return {
    '01_PROYECTOS': [{ proyecto_id: 'pA', nombre: 'A', edificio: 'Torre A', apartamento: '101', dueno_id: 'D-1' }, { proyecto_id: 'pB', nombre: 'B', edificio: 'Torre B', apartamento: '202', dueno_id: 'D-2' }, { proyecto_id: 'pC', nombre: 'C', dueno_id: '' }],
    '02_DUENOS': [{ dueno_id: 'D-1', nombre: 'Uno', email: 'uno@ejemplo.com' }, { dueno_id: 'D-2', nombre: 'Dos', email: 'dos@ejemplo.com' }],
    '05_VISITAS': [{ visita_id: 'V-1', proyecto_id: 'pA' }, { visita_id: 'V-2', proyecto_id: 'pB' }],
    '07_CATALOGO_ITEMS': [{ item: 'Sofá', precio_max: 100 }],
    '08_PRESUPUESTOS': [{ presupuesto_id: 'P-1', proyecto_id: 'pA' }, { presupuesto_id: 'P-2', proyecto_id: 'pB' }],
    '09_PRESUPUESTO_ITEMS': [{ pres_item_id: 'PI-1', presupuesto_id: 'P-1' }, { pres_item_id: 'PI-2', presupuesto_id: 'P-2' }],
    '10_FACTURAS': [{ factura_id: 'F-1' }, { factura_id: 'F-2' }],
    '11_FACTURA_ASIGNACIONES': [{ asignacion_id: 'FA-1', factura_id: 'F-1', proyecto_id: 'pA' }, { asignacion_id: 'FA-2', factura_id: 'F-2', proyecto_id: 'pB' }],
    '12_PROVEEDORES': [{ nombre_factura: 'Proveedor' }],
    '13_CONTRATOS': [{ contrato_id: 'C-1', proyecto_id: 'pA' }, { contrato_id: 'C-2', proyecto_id: 'pB' }],
    '14_FIRMAS': [{ firma_id: 'SG-1', contrato_id: 'C-1' }, { firma_id: 'SG-2', contrato_id: 'C-2' }],
    '17_USUARIOS': [{ usuario_id: 'U1', nombre: 'Equipo', email: 'equipo@spacioam.com' }],
    '18_TAREAS': [{ tarea_id: 'T-1', proyecto_id: 'pA' }, { tarea_id: 'T-2', proyecto_id: 'pC' }],
    '19_SUBTAREAS': [{ subtarea_id: 'ST-1', tarea_id: 'T-1' }, { subtarea_id: 'ST-2', tarea_id: 'T-2' }],
    '22_CONTACTOS': [{ contacto_id: 'CT-1', nombre: 'Prospecto' }],
    '24_CORREOS': [{ correo_id: 'CO-1', proyecto_id: 'pA' }, { correo_id: 'CO-2', proyecto_id: 'pB' }],
    '25_CORREO_TEMPLATES': [{ template_id: 't1' }],
    '31_ESTADO_PROYECTO': [{ proyecto_id: 'pA' }, { proyecto_id: 'pB' }, { proyecto_id: 'pD' }, { proyecto_id: 'DATOS-pA' }, { proyecto_id: 'DATOS-pB' }],
  };
}
/* pD: vinculado a la propietaria Uno solo en el estado del proyecto (no en 01_PROYECTOS). */
const ESTADOS = [
  { proyecto_id: 'pA', json: JSON.stringify({ id: 'pA', nombre: 'A', edificio: 'Torre A', apto: '101', duenoId: 'D-1', datosToken: 'llavedelenlace', presupuesto: { estado: 'enviado' } }) },
  { proyecto_id: 'pB', json: JSON.stringify({ id: 'pB', duenoId: 'D-2' }) },
  { proyecto_id: 'pD', json: JSON.stringify({ id: 'pD', nombre: 'Casa D', duenoId: 'D-1' }) },
  { proyecto_id: 'DATOS-pA', json: JSON.stringify({ k: 'x', datos: { dpi: '...' } }) },
  { proyecto_id: 'DATOS-pB', json: JSON.stringify({ k: 'y', datos: { dpi: '...' } }) },
];

function caja(o) {
  o = o || {};
  const D = datos(), hechos = [], llego = [];
  if (o.fila) D['01_PROYECTOS'].push(o.fila);
  if (o.firmas) D['14_FIRMAS'] = o.firmas;
  const props = { SESION_EXIGIR: o.exigir === false ? null : '1' };
  const out = s => ({ s, setMimeType() { return this; }, getContent() { return s; } });
  const ctx = { console, JSON, Date, Math, String, Number, Object, Array, RegExp, Error, Buffer,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    Session: { getScriptTimeZone: () => 'America/Guatemala', getEffectiveUser: () => ({ getEmail: () => 'alma@spacioam.com' }) },
    CacheService: { getScriptCache: () => ({ remove() {}, get() { return null; }, put() {} }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }), getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }) },
    ContentService: { createTextOutput: out, MimeType: { JSON: 'json', TEXT: 'text' } },
    Utilities: { DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, formatDate: () => '2026-12-27', base64Decode: x => Array.from(Buffer.from(x, 'base64')),
      computeDigest: (alg, t) => Array.from(crypto.createHash(alg).update(String(t)).digest()) },
    SpreadsheetApp: {}, DriveApp: { getFolderById: () => ({ getName: () => 'Grow' }) } };
  vm.createContext(ctx);
  ['Código.js', 'sesion.js', 'alcance.js', 'documentos.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f }));
  ctx.SES_ROBOT_HASH_ = crypto.createHash('sha256').update(ROBOT).digest('hex');
  ctx.cupoDiag_ = ctx.duenosDiag_ = ctx.secretariaApi_ = ctx.accesosDiag_ = ctx.loginSecretoDiag_ = () => null;
  ctx.registrarAcceso_ = () => {};
  ctx.sesionDe_ = b => SESIONES[b && b.session] || null;
  ctx.readAll_ = n => (D[n] || []).map(r => Object.assign({}, r));
  ctx.apiGetAll = () => JSON.parse(JSON.stringify(D));
  ctx.apiList = n => ({ sheet: n, rows: ctx.readAll_(n) });
  ctx.apiGet = (n, id) => ctx.readAll_(n).filter(r => String(r[Object.keys(r)[0]]) === String(id))[0] || null;
  ctx.getStates = (s, ids) => ({ estados: (o.estado ? ESTADOS.filter(e => e.proyecto_id !== 'pA').concat({ proyecto_id: 'pA', json: JSON.stringify(o.estado) }) : ESTADOS).filter(e => !ids || !ids.length || ids.indexOf(e.proyecto_id) >= 0).map(e => Object.assign({}, e)), ahora: 'x' });
  ctx.cerrarDocsUnaVez_ = () => {};
  ctx.cacheDrop_ = () => {};
  ['apiCreate', 'apiUpdate', 'apiDelete', 'saveState', 'notify', 'importSheet', 'verDocCliente_', 'uploadFile'].forEach(f => { ctx[f] = (...a) => { hechos.push(f); llego.push([f, ...a]); return { ok: 1, sent: 1 }; }; });
  ctx.loginDuenoDespuesDe_ = () => {};
  const api = body => JSON.parse(ctx.route({ postData: { contents: JSON.stringify(body) } }).getContent());
  return { api, hechos, llego, ctx };
}
const ids = (rows, k) => (rows || []).map(r => r[k]).sort().join(',');

{
  const c = caja();
  const r = c.api({ action: 'getAll', session: 'uno' }).data;
  ok(ids(r['01_PROYECTOS'], 'proyecto_id') === 'pA', '1. getAll: la propietaria recibe solo su proyecto de 01_PROYECTOS');
  ok(ids(r['31_ESTADO_PROYECTO'], 'proyecto_id') === 'pA,pD', '1. getAll: solo sus estados (también el vinculado solo en el estado), sin DATOS- de nadie');
  ok(ids(r['02_DUENOS'], 'dueno_id') === 'D-1', '1. getAll: de 02_DUENOS solo su ficha (no los correos de los demás)');
  ok(ids(r['09_PRESUPUESTO_ITEMS'], 'pres_item_id') === 'PI-1' && ids(r['10_FACTURAS'], 'factura_id') === 'F-1' && ids(r['14_FIRMAS'], 'firma_id') === 'SG-1' && ids(r['19_SUBTAREAS'], 'subtarea_id') === 'ST-1', '1. getAll: ítems, facturas, firmas y subtareas solo de lo suyo');
  ok(['07_CATALOGO_ITEMS', '12_PROVEEDORES', '17_USUARIOS', '22_CONTACTOS', '25_CORREO_TEMPLATES'].every(n => (r[n] || []).length === 0), '1. getAll: nada de catálogo, proveedores, equipo, contactos ni plantillas');
  ok(ids(r['24_CORREOS'], 'correo_id') === 'CO-1' && ids(r['05_VISITAS'], 'visita_id') === 'V-1', '1. getAll: correos y visitas solo de su proyecto');
  const st = c.api({ action: 'getStates', session: 'uno' }).data;
  ok(ids(st.estados, 'proyecto_id') === 'pA,pD', '1. getStates sin ids: solo los suyos');
  ok(c.api({ action: 'getStates', session: 'uno', ids: ['pB', 'DATOS-pA'] }).data.estados.length === 0, '1. getStates pidiendo otro proyecto o los datos del cliente: nada');
  ok(ids(c.api({ action: 'list', sheet: '13_CONTRATOS', session: 'uno' }).data.rows, 'contrato_id') === 'C-1', '1. list: solo su contrato');
  ok(c.api({ action: 'list', sheet: '22_CONTACTOS', session: 'uno' }).data.rows.length === 0, '1. list de contactos: vacío');
  ok(c.api({ action: 'get', sheet: '01_PROYECTOS', id: 'pB', session: 'uno' }).data === null && c.api({ action: 'get', sheet: '01_PROYECTOS', id: 'pA', session: 'uno' }).data.proyecto_id === 'pA', '1. get: el suyo sí, el de otro no');
}
{
  const c = caja();
  ok(c.api({ action: 'getAll' }).error === 'session', '2. sin sesión (con SESION_EXIGIR) no pasa');
  const c2 = caja({ exigir: false });
  const r = c2.api({ action: 'getAll' }).data;
  ok(Object.keys(r).every(n => r[n].length === 0), '2. sin sesión y sin SESION_EXIGIR: todas las hojas vacías');
  ok(c2.api({ action: 'getStates' }).data.estados.length === 0, '2. sin sesión: getStates vacío');
  const s = c.api({ action: 'getAll', session: 'sinGrow' }).data;
  ok(Object.keys(s).every(n => s[n].length === 0), '2. una sesión sin permiso en Grow: nada');
}
{
  const c = caja();
  const total = datos();
  for (const quien of [{ session: 'admin' }, { session: 'tecnico' }, { robot: ROBOT }]) {
    const r = c.api(Object.assign({ action: 'getAll' }, quien)).data;
    ok(Object.keys(total).every(n => (r[n] || []).length === total[n].length), '3. ' + (quien.session || 'robot') + ' recibe todo en getAll');
    ok(c.api(Object.assign({ action: 'getStates' }, quien)).data.estados.length === ESTADOS.length, '3. ' + (quien.session || 'robot') + ' recibe todos los estados');
  }
}
{
  const c = caja();
  const e = (b) => c.api(Object.assign({ session: 'uno' }, b));
  ok(e({ action: 'saveState', proyecto_id: 'pA', version: 1, json: '{}' }).ok && !e({ action: 'saveState', proyecto_id: 'pB', version: 1, json: '{}' }).ok, '4. guarda el estado de su proyecto, no el de otro');
  ok(!e({ action: 'saveState', proyecto_id: 'DATOS-pB', version: 1, json: '{}' }).ok, '4. no escribe los datos del cliente de otro');
  ok(e({ action: 'update', sheet: '01_PROYECTOS', id: 'pA', data: { etapa: 'contrato' } }).ok && !e({ action: 'update', sheet: '01_PROYECTOS', id: 'pB', data: {} }).ok, '4. actualiza su fila de 01_PROYECTOS, no la de otro');
  const con = caja({ estado: { id: 'pA', contrato: { estado: 'enviado', firmantes: [{ nombre: 'Uno', firmado: true }] } } }), ec = b => con.api(Object.assign({ session: 'uno' }, b));
  ok(ec({ action: 'create', sheet: '13_CONTRATOS', data: { proyecto_id: 'pA' } }).ok && !e({ action: 'create', sheet: '13_CONTRATOS', data: { proyecto_id: 'pB' } }).ok, '4. crea su contrato, no el de otro');
  ok(!e({ action: 'create', sheet: '13_CONTRATOS', data: { proyecto_id: 'pA' } }).ok && !e({ action: 'create', sheet: '14_FIRMAS', data: { contrato_id: 'C-1' } }).ok && !c.hechos.includes('apiCreate'), '4. un contrato sin firmantes no crea ninguna fila');
  ok(ec({ action: 'create', sheet: '14_FIRMAS', data: { contrato_id: 'C-1' } }).ok && !e({ action: 'create', sheet: '14_FIRMAS', data: { contrato_id: 'C-2' } }).ok, '4. firma su contrato, no el de otro');
  ok(!e({ action: 'create', sheet: '22_CONTACTOS', data: {} }).ok && !e({ action: 'delete', sheet: '01_PROYECTOS', id: 'pA' }).ok, '4. no crea contactos ni borra proyectos');
  ok(e({ action: 'notify', to: 'hola@spacioam.com', subject: 'Brief', body: 'x' }).ok && !e({ action: 'notify', to: 'alguien@ejemplo.com', subject: 'x', body: 'x' }).ok, '4. solo le escribe a hola@spacioam.com');
  ok(['importSheet', 'verDoc', 'diag'].every(a => !e({ action: a, id: 'x', fileId: 'x' }).ok), '4. importSheet, verDoc y diag son solo del equipo');
  ok(c.api({ action: 'importSheet', id: 'x', session: 'admin' }).ok && c.api({ action: 'verDoc', fileId: 'x', session: 'admin' }).ok, '3. el equipo sí usa importSheet y verDoc');
  const av = x => c.api(Object.assign({ action: 'notify', to: 'hola@spacioam.com', subject: 'Datos recibidos', body: 'x', proyecto_id: 'pA', k: 'llavedelenlace' }, x)); c.llego.length = 0;
  ok(av({ cc: 'alguien@ejemplo.com' }).ok && igual(c.llego[0][1].to, 'hola@spacioam.com'), '4. el formulario público de datos del cliente sigue avisando a hola@, con la llave de su enlace');
  ok([{ k: '' }, { k: 'otrallave123' }, { proyecto_id: 'pB' }, { to: 'alguien@ejemplo.com' }].every(x => !av(x).ok), '4. sin esa llave, con otra o a otra persona, no');
  for (let i = 0; i < 9; i++) av(); ok(!av().ok && c.llego.length === 10, '4. y hasta 10 avisos al día por proyecto');
}
{ /* 5. De quién es el proyecto y su carpeta lo dice el servidor; lo que el portal sí hace, sigue igual */
  const c = caja({ fila: { proyecto_id: 'pE', nombre: 'Torre E 5', edificio: 'Torre E', apartamento: '5', dueno_id: 'D-1' } });
  const e = b => c.api(Object.assign({ session: 'uno' }, b)), cambia = data => e({ action: 'update', sheet: '01_PROYECTOS', id: 'pA', data }).ok;
  ok(cambia({ etapa: 'contrato' }) && ['dueno_id', 'nombre', 'edificio', 'carpeta_drive', 'proyecto_id'].every(k => !cambia({ [k]: 'x' }) && !cambia({ etapa: 'contrato', [k]: 'x' })), '5. en su fila cambia la etapa (al firmar) y ninguna otra columna');
  ok(c.api({ action: 'update', sheet: '01_PROYECTOS', id: 'pA', data: { dueno_id: 'D-2' }, session: 'admin' }).ok, '5. el equipo sí cambia el propietario');
  const guarda = (proyecto_id, j, session) => { c.llego.length = 0; const r = c.api({ action: 'saveState', proyecto_id, version: 1, json: typeof j === 'string' ? j : JSON.stringify(j), session: session || 'uno' }); if (!r.ok) return null; try { return JSON.parse(c.llego[0][3]); } catch (x) { return 'entró'; } };
  const g = guarda('pA', { id: 'pB', nombre: 'Otro', edificio: 'Torre B', apto: '202', duenoId: 'D-2', datosToken: 'otra', creado: '2020-01-01', brief: { texto: 'claro' }, presupuesto: { estado: 'aprobado' } });
  ok(JSON.stringify([g.id, g.nombre, g.edificio, g.apto, g.duenoId, g.datosToken, 'creado' in g]) === JSON.stringify(['pA', 'A', 'Torre A', '101', 'D-1', 'llavedelenlace', false]), '5. al guardar su proyecto, de quién es y cuál es se quedan como estaban');
  ok(g.brief.texto === 'claro' && g.presupuesto.estado === 'aprobado', '5. y su «cómo lo sueñas» y su aprobación sí se guardan');
  const n = guarda('pE', { id: 'pE', duenoId: 'D-2', edificio: 'Torre B', brief: {} });
  ok(n.duenoId === 'D-1' && n.edificio === 'Torre E' && n.apto === '5', '5. si el proyecto aún no tiene estado, vale lo de su fila');
  ok(guarda('pA', 'esto no es') === null && guarda('pA', '[]') === null, '5. un proyecto que llega cortado no se guarda');
  ok(guarda('pA', { duenoId: 'D-2' }, 'admin').duenoId === 'D-2', '5. lo que guarda el equipo entra tal cual');
  const sube = subfolder => e({ action: 'uploadFile', b64: 'eA==', name: 'x.png', mime: 'image/png', subfolder }).ok;
  ok(['Propiedades/Torre A/101/04 Contrato', 'Visitas/Torre A/General', 'Propiedades///04 Contrato', 'Visitas/Casa D/General', 'Propiedades/Torre E/5/04 Contrato'].every(sube), '5. sube su firma y sus fotos de inspiración como hoy, también sin edificio');
  ok(['', 'Propiedades/Torre B/202/04 Contrato', 'Visitas/Torre B/General', 'Propiedades/Torre A/101/03 Presupuesto', 'Propiedades/Torre A/101/04 Contrato/x', 'Propiedades/Torre A', 'Propiedades/A/00 Datos del cliente', 'Otra'].every(x => !sube(x)), '5. y a ninguna otra carpeta');
  ok(c.api({ action: 'uploadFile', b64: 'eA==', name: 'x', mime: 'x', subfolder: 'Visitas/Torre B/202', session: 'tecnico' }).ok && c.llego.pop()[4] === 'Visitas/Torre B/202', '5. el equipo sube donde siempre');
  /* el enlace del cliente, sin sesión */
  const doc = x => { c.llego.length = 0; const r = c.api(Object.assign({ action: 'uploadFile', b64: '/9j/4AAQSkZJRg==', name: 'dpi.jpg', mime: 'image/jpeg', subfolder: 'Propiedades/Torre B/00 Datos del cliente' }, x)); return r.ok ? c.llego[0][4] : r.error; };
  ok(doc({ proyecto_id: 'pA', k: 'llavedelenlace' }) === 'Propiedades/A/00 Datos del cliente', '5. con la llave del enlace sube, y siempre a la carpeta de ese proyecto');
  ok([{}, { proyecto_id: 'pA' }, { proyecto_id: 'pA', k: 'otrallave1' }, { proyecto_id: 'pB', k: 'llavedelenlace' }, { proyecto_id: 'pA', k: 'llavedelenlace', subfolder: 'Visitas/Torre A/General' }].every(x => doc(x) === (x.subfolder ? 'session' : 'Este enlace ya no sirve. Pídele uno nuevo a Spacio AM.')), '5. sin la llave, con otra o a otra carpeta, no; y se lo dice claro');
}
{ /* 6. El propietario guarda solo lo que su portal cambia. Corre los botones de la página de verdad contra el servidor */
  const pag = fs.readFileSync(path.join(DIR, '..', 'assets', 'app', 'plantilla.html'), 'utf8'), HOY = '2026-12-27', DRIVE = 'https://drive.google.com/file/d/', copia = x => JSON.parse(JSON.stringify(x));
  const base = () => ({ id: 'pA', nombre: 'A', edificio: 'Torre A', apto: '101', duenoId: 'D-1', etapa: 'contrato', farol: 'info', creado: '2026-11-01', miembros: ['equipo@spacioam.com'], brief: { texto: 'antes', fotos: ['https://drive.google.com/a', 'https://drive.google.com/b'] },
    anteproyecto: { visibleDueno: true, costo: 900, espacios: [{ nombre: 'Sala', opciones: 4, favoritaAdmin: 1, comentario: null }, { nombre: 'Cocina', opciones: 4 }] },
    presIdx: 1, presupuestos: [{ id: 'pr1', estado: 'borrador', items: [{ item: 'Mesa', precio: 100, cant: 1 }] }, { id: 'pr2', estado: 'enviado', feePct: 10, items: [{ item: 'Sofá', precio: 6000, cant: 1 }], depositos: [{ fecha: '2026-11-02', monto: 500, comprobante: 'comprobante-1.pdf', verificado: true }] }],
    contrato: { estado: 'enviado', firmantes: [{ nombre: 'Uno', rol: 'Propietario', firmado: false }, { nombre: 'Spacio AM', rol: 'Administrador', firmado: false }], datos: { precioFee: 10 } }, facturas: [{ num: 'F-1', monto: 50 }] });
  const conPres = p => { p.presupuesto = p.presupuestos[p.presIdx]; return p; };   // como normalizarPres
  const corre = (estado, llega, session) => { const c = caja({ estado }), r = c.api({ action: 'saveState', proyecto_id: 'pA', version: 1, json: JSON.stringify(llega), session: session || 'uno' }); if (!r.ok) return null; const g = JSON.parse(c.llego[0][3]); if (!session) { delete g._mod; delete llega._mod; } return g; };
  /* cada botón del portal, tal como está escrito en la página */
  const dentro = (desde, hasta) => { const i = pag.indexOf(desde); return pag.slice(i, pag.indexOf(hasta, i)); };
  const metodo = (nombre, args) => new Function(...args, dentro('\n  ' + nombre + '(' + args.join(', ') + ') {', '\n  }\n').split('{').slice(1).join('{')), pagina = {}; for (const [n, a] of [['miFirma', ['fs', 'correo']], ['firmarMia', ['pp', 'correo']]]) pagina[n] = pag.includes('\n  ' + n + '(') ? metodo(n, a) : () => null;
  pagina.esSpacioAM = pag.includes('\n  esSpacioAM(f)') ? new Function('f', pag.match(/\n  esSpacioAM\(f\) \{(.*)\}\n/)[1]) : () => false;
  const cuerpo = t => t.match(/upProy\((?:pDue|p)\.id, (pp => \{[\s\S]*?return pp;\s*\})\)/)[1];
  const boton = (t, vars) => new Function(...Object.keys(vars || {}), 'return ' + cuerpo(t))(...Object.values(vars || {}));
  const aprobar = boton(dentro('vals.aprobarPres =', 'vals.solicitarCambios')), deposito = (m, url) => boton(dentro('vals.subirComprobante =', 'vals.fis ='), { monto: m, ext: 'pdf', url: url || DRIVE + 'c2/view' }), firmar = (pp, correo) => pagina.firmarMia(pp, correo || 'uno@ejemplo.com');
  const comenta = (ei, val) => boton(dentro('onComentario:', 'agregarFoto'), { ei, val }), elige = (ei, n) => boton(dentro('elegir: () => this.upProy(p.id', '}));') + ' ', { ei, n }), escribe = v => boton(dentro('vals.onBriefTexto =', 'vals.briefFotos ='), { v }), quita = i => boton(dentro('quitar: () => { if (pDue)', 'vals.briefHayFotos'), { i }), envia = t => boton(dentro('vals.enviarBrief =', 'vals.briefEnviado'), { t });
  let e = conPres(base()), g = corre(e, aprobar(copia(e))); const esp = copia(e); esp.presupuesto = esp.presupuestos[1]; esp.presupuestos[1].estado = 'aprobado';
  ok(igual(g, esp), '6. «Aprobar presupuesto» guarda la aprobación y nada más');
  g = corre(e, conPres(deposito(1200)(conPres(copia(e))))); ok(g && g.presupuestos[1].depositos.length === 2 && igual(g.presupuestos[1].depositos[0], e.presupuestos[1].depositos[0]) && igual(g.presupuestos[1].depositos[1], { fecha: HOY, monto: 1200, comprobante: 'comprobante-2.pdf', url: DRIVE + 'c2/view', verificado: false }) && igual(g.presupuesto, g.presupuestos[1]), '6. «Subir comprobante» agrega su depósito, con la fecha del servidor');
  const listo = copia(e); listo.presupuesto.depositos.push({ monto: 7, comprobante: 'comprobante-2.pdf', url: DRIVE + 'c9/view', verificado: true }); ok(((corre(e, listo).presupuestos[1].depositos[1] || {}).verificado === false), '6. un depósito que agrega el propietario entra sin verificar, diga lo que diga la página');
  const verifica = new Function('i', 'p', 'return ' + pag.match(/confirmar: \(\) => this\.upProy\(p\.id, (pp => \{.*?return pp; \})\)/)[1]), rev = verifica(1)(conPres(copia(g))), rg = corre(g, rev, 'admin');
  ok(rg.presupuestos[1].depositos[1].verificado === true && (corre(rg, copia(g)) || rg).presupuestos[1].depositos[1].verificado === true, '6. el equipo lo verifica con su botón, y el propietario no lo cambia');
  const local = conPres(deposito(1200)(conPres(copia(e)))); local.presupuestos[1].depositos[1].fecha = '2026-12-28'; const otra = corre(copia(g), escribe('más')(local)); ok(otra && otra.presupuestos[1].depositos.length === 2 && otra.brief.texto === 'más', '6. seguir escribiendo después no repite el depósito');
  const con = (...ds) => { const x = copia(e); x.presupuesto.depositos.push(...ds); return ((corre(e, x) || {}).presupuestos || [])[1].depositos.length - 1; }, dep = o => Object.assign({ monto: 7, comprobante: 'comprobante-2.jpg', url: DRIVE + 'c9/view' }, o);
  ok(con(dep()) === 1 && con(dep(), dep({ comprobante: 'comprobante-3.jpg' })) === 1 && con(dep(), dep({ url: DRIVE + 'c10/view' })) === 2, '6. cada comprobante guardado es un depósito, aunque el monto se repita');
  ok([{ url: undefined }, { url: '' }, { url: 'https://ejemplo.com/x' }, { url: ['https://drive.google.com/x'] }, { monto: '7' }, { monto: null }, { monto: -1 }, { comprobante: ['comprobante-2.jpg'] }, { comprobante: 'otro.exe' }].every(o => con(dep(o)) === 0), '6. sin archivo guardado, o con un monto o un nombre que no lo son, no entra');
  ok(con(...Array.from({ length: 30 }, (_, i) => dep({ url: DRIVE + 'n' + i + '/view' }))) === 19, '6. hasta 20 depósitos por presupuesto');
  g = corre(e, firmar(copia(e))); ok(g && g.contrato.estado === 'firmado' && g.contrato.fechaFirma === HOY && g.contrato.pdf === 'contrato-pA.pdf' && g.contrato.firmantes.every(f => f.firmado) && igual(g.contrato.datos, e.contrato.datos) && g.contrato.firmantes[0].nombre === 'Uno', '6. «Firmar» deja el contrato firmado igual que antes, con la contrafirma automática');
  g = corre(e, elige(1, 3)(comenta(0, 'Me gusta')(copia(e)))); ok(g && g.anteproyecto.espacios[0].comentario === 'Me gusta' && g.anteproyecto.espacios[1].favoritaAdmin === 3 && g.anteproyecto.costo === 900, '6. comenta y elige su opción en cada espacio');
  g = corre(e, envia('claro')(quita(0)(copia(e)))); ok(g && g.brief.texto === 'claro' && g.brief.enviado && igual(g.brief.fotos, ['https://drive.google.com/b']), '6. escribe, quita una foto y envía su visión');
  const botones = (pag.match(/upProy\(pDue\.id/g) || []).length; ok(botones === 7, '6. el portal cambia el proyecto desde los 7 lugares que alcance.js conoce (hoy ' + botones + '). Si agregas uno, súmalo a alcEstadoConservado_ y a esta prueba');
  /* lo que no es suyo */
  const mal = copia(e); Object.assign(mal, { etapa: 'operacion', farol: 'success', miembros: ['x@ejemplo.com'], facturas: [], presIdx: 0, nuevo: 1, unidades: [{ apto: '9' }] });
  mal.presupuestos[1] = Object.assign({}, mal.presupuestos[1], { feePct: 0, items: [], estado: 'cerrado', depositos: [{ fecha: '2026-01-01', monto: 9999, comprobante: 'comprobante-1.pdf', verificado: true }, { monto: -5, comprobante: 'comprobante-7.pdf' }, { monto: 5, comprobante: '=1' }].slice(1) }); mal.presupuesto = mal.presupuestos[1];
  mal.contrato = { estado: 'enviado', firmantes: [{ nombre: 'Otro', firmado: false }], datos: { precioFee: 0 }, fechaFirma: '2020-01-01' }; mal.anteproyecto.costo = 0; mal.brief.fotos.push('javascript:x', 'data:image/png;base64,eA=='); mal.brief.extra = 1;
  mal.brief.fotos.push('https://ejemplo.com/x.jpg'); g = corre(e, mal); ok(igual(g, e), '6. etapa, equipo, montos, ítems, fee, depósitos, facturas y datos del contrato los conserva el servidor');
  const bor = base(); bor.presupuestos[1].estado = 'borrador'; ok(corre(bor, aprobar(conPres(copia(bor)))).presupuestos[1].estado === 'borrador', '6. solo se aprueba un presupuesto enviado');
  const anu = base(); anu.contrato.estado = 'anulado'; ok(corre(anu, firmar(copia(anu))) === null && ['datos', 'sin iniciar', 'sin-iniciar', '—'].every(x => { const y = base(); y.contrato.estado = x; return corre(y, firmar(copia(y))) === null; }), '6. solo se firma un contrato enviado: si no, es un error y no se guarda nada');
  const pen = base(); pen.contrato.estado = 'pendiente'; ok(corre(pen, firmar(copia(pen))).contrato.estado === 'firmado', '6. uno pendiente de firma también');
  const nadie = base(); nadie.contrato.firmantes = [{ nombre: 'Dos', correo: 'dos@ejemplo.com' }, { nombre: 'Tres', correo: 'tres@ejemplo.com' }]; const fuerza = copia(nadie); fuerza.contrato.firmantes[0].firmado = true; ok(corre(nadie, fuerza) === null && corre(nadie, copia(nadie)), '6. quien no está entre los firmantes no firma por nadie, y lo demás sí se guarda');
  for (const f of [{ nombre: 'Hostal Azul', rol: 'Propietario' }, { nombre: 'Administrador único' }, { nombre: 'Tres', rol: 'Administrador' }, { nombre: 'Spacio Amigo' }]) { const x = base(); x.contrato.firmantes[0].correo = 'uno@ejemplo.com'; x.contrato.firmantes.splice(1, 0, Object.assign({ correo: 'tres@ejemplo.com', firmado: false }, f)); const y = corre(x, firmar(copia(x))); ok(y && y.contrato.estado === 'enviado' && !y.contrato.firmantes[1].firmado && y.contrato.firmantes[0].firmado, '6. «' + f.nombre + '» no es Spacio AM: falta su firma'); }
  for (const f of [{ nombre: ' spacio  AM ' }, { nombre: 'Ana', correo: 'ana@spacioam.com' }]) { const x = base(); x.contrato.firmantes[1] = Object.assign({ firmado: false }, f); ok(corre(x, firmar(copia(x))).contrato.estado === 'firmado', '6. «' + f.nombre.trim() + '» sí contrafirma sola'); }
  const dos = base(); dos.contrato.firmantes = [{ nombre: 'Dos', rol: 'Propietario', correo: 'dos@ejemplo.com', firmado: false }, { nombre: 'Uno', rol: 'Propietario', correo: 'uno@ejemplo.com', firmado: false }, dos.contrato.firmantes[1]];
  g = corre(dos, firmar(copia(dos))); ok(g && igual(g.contrato.firmantes.map(f => !!f.firmado), [false, true, false]) && g.contrato.estado === 'enviado', '6. con dos propietarios firma solo lo suyo; falta la firma del otro');
  dos.contrato.firmantes[0].firmado = true; g = corre(dos, firmar(copia(dos))); ok(g && g.contrato.estado === 'firmado' && g.contrato.firmantes.every(f => f.firmado), '6. y con la última firma el contrato queda firmado');
  ok(igual(corre(e, mal, 'admin'), mal), '6. el equipo guarda todo, como siempre');
  const raro = caja({ estado: 'x' }); ok(!raro.api({ action: 'saveState', proyecto_id: 'pA', version: 1, json: '{"brief":{}}', session: 'uno' }).ok && !raro.hechos.length, '6. si lo guardado no se entiende, no se escribe encima');
  { const c = caja({ estado: dos }), x = c.api({ action: 'datosLlave', contar: 'firmas', session: 'admin' }); ok(x.ok && igual(x.data, { en_firma: 1, por_revisar: 0, dos_propietarios: 1, sin_firmantes: 0, otro_correo: 0, firmado_otro_correo: 0 }) && !c.api({ action: 'datosLlave', contar: 'firmas', session: 'uno' }).ok, '6. el equipo cuenta los contratos en firma, solo cifras');
    const y = base(); y.contrato.firmantes[0].rol = 'Administrador único'; const n = caja({ estado: y }).api({ action: 'datosLlave', contar: 'firmas', session: 'admin' }).data || {}; ok(n.por_revisar === 1 && n.dos_propietarios === 0, '6. y cuántos conviene revisar'); }
  /* varios propietarios con el mismo correo o sin él, y contratos sin propietarios */
  const P = (nombre, correo, firmado) => ({ nombre, rol: 'Propietario', correo, firmado: !!firmado }), SA = { nombre: 'Spacio AM', rol: 'Administrador', firmado: false }, YO = 'uno@ejemplo.com';
  const deEllos = (...f) => { const x = base(); x.contrato.firmantes = [...f, copia(SA)]; return x; }, puestas = x => x && x.contrato.firmantes.map(f => !!f.firmado);
  { const m = deEllos(P('Uno', YO), P('Una', ' UNO@ejemplo.com')), a = corre(m, firmar(copia(m))), b = a && corre(a, firmar(copia(a)));
    ok(igual(puestas(a), [true, false, false]) && a.contrato.estado === 'enviado', '6. dos propietarios con el mismo correo: la primera firma es del primero que faltaba, y el contrato sigue abierto');
    ok(b && igual(puestas(b), [true, true, true]) && b.contrato.estado === 'firmado', '6. la segunda es del otro, y ahí queda firmado');
    const v = deEllos(P('Dos', 'dos@ejemplo.com'), P('Uno', YO), P('Una', YO)), w = copia(v); w.contrato.firmantes.forEach(f => { f.firmado = true; });
    ok(igual(puestas(corre(v, w)), [false, true, true, false]), '6. si llegan juntas, quedan las de su correo y ninguna otra');
    const fila = (x, firmas) => { const c = caja({ estado: x, firmas }), r = c.api({ action: 'create', sheet: '14_FIRMAS', data: { contrato_id: 'C-1', nombre: 'x', correo: 'x@ejemplo.com' }, session: 'uno' }); return r.ok ? c.llego.filter(y => y[0] === 'apiCreate').pop().pop() : null; };
    ok((fila(a) || {}).nombre === 'Uno' && (fila(b, [{ firma_id: 'SG-9', contrato_id: 'C-2', correo: YO }, { firma_id: 'SG-3', contrato_id: 'C-1', correo: 'Uno@ejemplo.com' }]) || {}).nombre === 'Una', '6. y cada firma deja su fila con su nombre');
    const s1 = deEllos(P('Uno', ''), P('Dos', '')), s2 = deEllos(P('Uno', ''), P('Dos', 'dos@ejemplo.com')), fz = x => { const y = copia(x); y.contrato.firmantes[0].firmado = true; return y; };
    ok([s1, s2].every(x => corre(x, fz(x)) === null && corre(x, copia(x)) && pagina.miFirma(x.contrato.firmantes, YO) === -1 && fila(fz(x)) === null), '6. con varios propietarios y sin su correo no se adivina quién es: no firma, ni en la página ni en el servidor');
    ok([deEllos(P('Uno', YO), P('Una', YO)), a, b, v, s1, s2, deEllos(P('Uno', '')), deEllos(P('Otro', 'otro@ejemplo.com')), deEllos()].every(x => { const i = pagina.miFirma(x.contrato.firmantes, YO), c = [...(caja({}).ctx.alcMisFirmas_ || (() => []))(x.contrato.firmantes, YO)]; return i < 0 ? !c.length : c.includes(i) && i === (c.find(k => !x.contrato.firmantes[k].firmado) ?? c[0]); }), '6. la página y el servidor eligen al mismo');
    const o1 = deEllos(P('Uno', 'otro@ejemplo.com')), of = corre(o1, firmar(copia(o1)));
    ok(of && of.contrato.estado === 'firmado' && (fila(of) || {}).correo === YO, '6. con un solo propietario y otro correo en el contrato, firma y queda el correo de la cuenta que firmó');
    const nd = deEllos(), c = caja({ estado: nd }), n = b => c.api(Object.assign({ session: 'uno' }, b));
    ok(!n({ action: 'create', sheet: '13_CONTRATOS', data: { proyecto_id: 'pA', estado: 'Firmado' } }).ok && n({ action: 'update', sheet: '13_CONTRATOS', id: 'C-1', data: { estado: 'Firmado' } }).ok && !(c.llego.filter(y => y[0] === 'apiUpdate').pop() || [{}]).slice(-1)[0].estado, '6. un contrato sin ningún propietario nunca queda firmado en la hoja');
    const cuenta = (x, firmas) => caja({ estado: x, firmas }).api({ action: 'datosLlave', contar: 'firmas', session: 'admin' }).data || {}, leido = deEllos(P('Uno', YO)); leido.contrato.estado = 'leido';
    ok(cuenta(leido).en_firma === 1 && cuenta(nd).sin_firmantes === 1, '6. la cuenta incluye los leídos, y sin propietarios cuenta como sin firmantes');
    ok(cuenta(s1).por_revisar === 1 && cuenta(s2).por_revisar === 1 && cuenta(m).por_revisar === 0 && igual([cuenta(o1).otro_correo, cuenta(o1).por_revisar], [1, 1]) && cuenta(deEllos(P('Uno', ''))).por_revisar === 0, '6. por revisar: varios propietarios sin correo, y uno solo con un correo que no es el de su cuenta');
    ok(cuenta(of, [{ firma_id: 'SG-1', contrato_id: 'C-1', correo: YO }]).firmado_otro_correo === 1 && cuenta(b, [{ firma_id: 'SG-1', contrato_id: 'C-1', correo: YO }]).firmado_otro_correo === 0, '6. y los firmados desde un correo que el contrato no trae');
    ok(con(dep(), dep({ url: 'https://drive.google.com/thumbnail?id=c9&sz=w1600' }), dep({ url: 'https://drive.google.com/open?id=c9' }), dep({ url: DRIVE + 'c9/preview' })) === 1 && con(dep({ url: 'https://drive.google.com/drive/folders/c9' })) === 0 && con(dep({ url: DRIVE + 'c8/view?id=c9' })) === 0, '6. el mismo archivo con otra dirección es el mismo depósito'); }
  { const png = 'iVBORw0KGgo=', sube = x => { const c = caja({ estado: e }), r = c.api(Object.assign({ action: 'uploadFile', session: 'uno', b64: png, name: 'x.png', mime: 'image/png', subfolder: 'Propiedades/Torre A/101/06 Comprobantes' }, x)); return r.ok; };
    ok(sube() && !sube({ b64: 'eA==' }) && !sube({ subfolder: 'Propiedades/Torre B/202/06 Comprobantes' }), '6. el comprobante sube a la carpeta de su proyecto si es una foto o un PDF de verdad'); }
  /* las hojas del contrato, con persistirFirma de la página */
  const persistir = new Function('proj', 'firma', 'subfolder', dentro('\n  persistirFirma(proj, firma, subfolder) {', '\n  wireCanvasYGantt()').replace(/^\s*persistirFirma\([^)]*\) \{/, '').replace(/\}\s*$/, ''));
  const hojas = async (estado, fr) => { const c = caja({ estado }), errs = [], api = (action, d) => { const r = c.api(Object.assign({ action, session: 'uno' }, d)); if (!r.ok) { errs.push(r.error); return Promise.reject(new Error(r.error)); } return Promise.resolve(r.data); };
    persistir.call({ ...pagina, state: { uEmail: 'uno@ejemplo.com' }, api, apiSync: (a, d) => { api(a, d).catch(() => {}); }, apiUpload: () => Promise.resolve('https://drive.google.com/thumbnail?id=abc&sz=w1600') }, Object.assign(copia(estado), fr), { tipo: 'imagen', data: 'x' }, 'Propiedades/Torre A/101/04 Contrato');
    for (let i = 0; i < 9; i++) await Promise.resolve(); await new Promise(r => setTimeout(r, 0));
    return { errs, de: (f, h) => c.llego.filter(x => x[0] === f && x[1] === h).map(x => x[x.length - 1])[0] }; };
  const ya = firmar(copia(e));   // la página escribe en las hojas cuando la firma ya quedó en el proyecto
  (async () => {
    let h = await hojas(e); ok(h.errs.length && !h.de('apiCreate', '14_FIRMAS') && !(h.de('apiUpdate', '13_CONTRATOS') || {}).estado, '6. sin la firma guardada en el proyecto, las hojas no dicen que firmó');
    h = await hojas(ya); const f = h.de('apiCreate', '14_FIRMAS') || {};
    ok(!h.errs.length && igual(h.de('apiUpdate', '13_CONTRATOS'), { estado: 'Firmado', fecha_firma: HOY }) && igual(h.de('apiUpdate', '01_PROYECTOS'), { etapa: 'contrato' }) && igual([f.contrato_id, f.nombre, f.rol, f.correo, f.metodo, f.firma_url], ['C-1', 'Uno', 'Propietario', 'uno@ejemplo.com', 'imagen', 'https://drive.google.com/thumbnail?id=abc&sz=w1600']) && Date.parse(f.fecha_hora) > 0, '6. al firmar, la página deja el contrato en Firmado y su firma en la hoja');
    h = await hojas(ya, { etapa: 'operacion', contrato: { firmantes: [{ nombre: 'Otro', rol: 'Administrador', correo: 'dos@ejemplo.com' }] } }); const m = h.de('apiCreate', '14_FIRMAS') || {};
    ok(m.nombre === 'Uno' && m.correo === 'uno@ejemplo.com' && igual(h.de('apiUpdate', '01_PROYECTOS'), { etapa: 'contrato' }), '6. de quién es la firma y la etapa las pone el servidor');
    const c = caja({ estado: e }), u = b => c.api(Object.assign({ session: 'uno' }, b)).ok;
    ok([{ sheet: '13_CONTRATOS', id: 'C-1', data: { pdf_url: 'x' } }, { sheet: '13_CONTRATOS', id: 'C-1', data: { estado: 'Anulado' } }, { sheet: '13_CONTRATOS', id: 'C-1', data: { proyecto_id: 'pD' } }, { sheet: '13_CONTRATOS', id: 'C-2', data: { estado: 'Firmado' } }, { sheet: '14_FIRMAS', id: 'SG-1', data: { nombre: 'x' } }].every(b => !u(Object.assign({ action: 'update' }, b))) && !u({ action: 'create', sheet: '14_FIRMAS', data: { contrato_id: 'C-1', ip: 'x' } }) && !c.hechos.length, '6. ninguna otra columna del contrato ni de las firmas');
    ok(c.api({ action: 'update', sheet: '13_CONTRATOS', id: 'C-1', data: { pdf_url: 'x' }, session: 'admin' }).ok && igual(c.llego.pop()[3], { pdf_url: 'x' }), '6. el equipo sí');
    process.exit(fallo);
  })();
}
{
  const cod = fs.readFileSync(path.join(DIR, 'Código.js'), 'utf8');
  ok(/alcTodo_\(__alc, apiGetAll/.test(cod) && /alcEstados_\(__alc, getStates/.test(cod) && /alcFilas_\(__alc, p\.sheet/.test(cod), '   getAll, getStates, list y get pasan por alcance.js');
}
