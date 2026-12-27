/* Lo que se escribe en las hojas de Grow entra como texto y se lee igual que se escribió; quién guardó lo dice el servidor.
   1) Nadie escribe filas con las funciones de Google directo: solo agregarFila_ y ponerFilas_ (Código.js).
   2) Crear, cambiar, guardar el estado, documentos y cuentas, con una hoja doble que interpreta las fórmulas como Google.
   3) «por»: el correo de la sesión, «robot» o «cliente · enlace».   node .github/hoja-segura.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const igual = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); ok(x === y, m + (x === y ? '' : ' → ' + x)); };

/* 1 · la regla */
const DIRECTO = /\.\s*appendRow\s*\(|\.\s*setValues\s*\(|\.\s*setValue\s*\((?!\s*celda_\()|\.\s*setFormula|\.\s*setRichTextValue|\.\s*copyTo\s*\(|\bSheets\s*\.\s*Spreadsheets\b|\[\s*['"`](appendRow|set(Value|Formula|RichTextValue)\w*|copyTo)['"`]\s*\]/;
ok(["sh.appendRow(f)", "r.setValues(v)", "r.setValue(x)", "r.setFormulaR1C1(x)", "r.setRichTextValue(t)", "r.setRichTextValues(t)", "r.copyTo(d)", "Sheets.Spreadsheets.Values.update(a, b, c)", "sh['appendRow'](f)", 'r["setValue"](x)', "r[ 'copyTo' ](d)"].every(l => DIRECTO.test(l)) &&
  !["r.setValue(celda_(x))", "agregarFila_(sh, f)", "ponerFilas_(r, f)", "r.getValues()", "o['nombre']"].some(l => DIRECTO.test(l)), 'la regla reconoce todas las formas de escribir directo y deja pasar las nuestras');
/* Un monto va como número: hoy la app no escribe las hojas de montos (viven en el estado del proyecto). La pantalla que empiece a hacerlo manda números. */
const MONTOS = /(create|update)"\s*,\s*\{\s*sheet:\s*"(07_|08_|09_|10_|11_)/;
ok(!MONTOS.test(fs.readFileSync(path.join(DIR, '..', 'assets', 'app', 'plantilla.html'), 'utf8')), 'ninguna pantalla manda montos escritos como texto a las hojas. Si una empieza a escribirlas, conviértelos con + o Number() antes y ajusta esta revisión');
const malas = [];
fs.readdirSync(DIR).filter(f => /\.js$/.test(f)).forEach(f => fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').forEach((l, i) => {
  if (/^function (agregarFila_|ponerFilas_)\(/.test(l)) return;
  if (DIRECTO.test(l)) malas.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 90));
}));
ok(!malas.length, 'nadie escribe en la hoja directo. Usa agregarFila_(sh, fila) o ponerFilas_(rango, filas), y setValue(celda_(x)) para una celda' + malas.map(x => '\n    ' + x).join(''));

/* 2 · la hoja doble: el apóstrofo se queda en la hoja, un número escrito es número y lo demás que empieza así es fórmula */
let hojas, formulas;
const entra = v => {
  if (typeof v !== 'string' || v === '') return v;
  if (v[0] === "'") return v.slice(1);
  if (/^\s*[+-]?\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  if (/^\s*[=+@-]/.test(v)) { formulas.push(v); return '#ERROR!'; }
  return v;
};
const hoja = (filas, nombre) => {
  const sh = { filas, getName: () => nombre, getLastRow: () => filas.length, getMaxRows: () => 1000, setFrozenRows() {}, deleteRow: n => filas.splice(n - 1, 1), appendRow: r => { filas.push(r.map(entra)); return sh; },
    getDataRange: () => ({ getValues: () => filas.map(r => r.slice()) }),
    getRange: (f, c, nf, nc) => { const g = { setNumberFormat: () => g, setFontWeight: () => g, setBackground: () => g, setFontColor: () => g,
      getValues: () => Array.from({ length: nf || 1 }, (_, i) => Array.from({ length: nc || 1 }, (_, j) => { const r = filas[f - 1 + i]; return r && r[c - 1 + j] !== undefined ? r[c - 1 + j] : ''; })),
      setValue: v => { filas[f - 1][c - 1] = entra(v); return g; },
      setValues: vs => { vs.forEach((v, i) => { const r = filas[f - 1 + i] = filas[f - 1 + i] || []; v.forEach((x, j) => { r[c - 1 + j] = entra(x); }); }); return g; } }; return g; } };
  return sh;
};
const ROBOT = 'llave-del-robot', out = s => ({ setMimeType() { return this; }, getContent: () => s });
const SES = { admin: { email: 'admin@ejemplo.com', apps: { grow: 'admin_principal' } }, dueno: { email: 'uno@ejemplo.com', apps: { grow: 'dueno' } } };
const ctx = { console: { log() {}, warn() {}, error() {} }, JSON, Date, Math, String, Number, Object, Array, RegExp, Error,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => ({ SPREADSHEET_ID: 'x', SESION_EXIGIR: '1' })[k] || null, setProperty() {} }) },
  Session: { getScriptTimeZone: () => 'America/Guatemala' }, CacheService: { getScriptCache: () => ({ remove() {}, get: () => null, put() {} }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) }, ContentService: { createTextOutput: out, MimeType: { JSON: 'json', TEXT: 'text' } },
  SpreadsheetApp: { openById: () => ({ getSheetByName: n => hojas[n] || null, insertSheet: n => (hojas[n] = hoja([], n)), getSheets: () => Object.values(hojas) }) }, DriveApp: {},
  Utilities: { formatDate: d => d.toISOString().slice(0, 10), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (a, t) => Array.from(crypto.createHash(a).update(String(t)).digest()) } };
vm.createContext(ctx);
['Código.js', 'sesion.js', 'alcance.js', 'documentos.js', 'enlaces.js', 'secretaria.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f }));
ctx.SES_ROBOT_HASH_ = crypto.createHash('sha256').update(ROBOT).digest('hex');
['cupoDiag_', 'duenosDiag_', 'secretariaApi_', 'accesosDiag_', 'loginSecretoDiag_'].forEach(f => { ctx[f] = () => null; });
ctx.registrarAcceso_ = ctx.loginDuenoDespuesDe_ = () => {}; ctx.sesionDe_ = b => SES[b && b.session] || null;
const api = b => JSON.parse(ctx.route({ postData: { contents: JSON.stringify(b) } }).getContent()), equipo = b => api(Object.assign({ session: 'admin' }, b));
const reset = () => { hojas = {}; formulas = []; Object.keys(ctx.SCHEMA).forEach(n => { hojas[n] = hoja([ctx.SCHEMA[n].slice()], n); }); };
const lee = (h, id) => equipo({ action: 'get', sheet: h, id }).data;

const RAROS = ['=1+1', '+1+1', '@algo', "'=1", '  =1', '\t=1', '\n+a', '- con guion', '-x', '+502 5555 0101', '-'];
reset();
RAROS.forEach((t, i) => equipo({ action: 'create', sheet: '22_CONTACTOS', data: { contacto_id: 'CT-' + i, nombre: t, info: t } }));
igual(RAROS.map((t, i) => lee('22_CONTACTOS', 'CT-' + i).nombre), RAROS, 'crear: cada texto se lee igual que se escribió, sin apóstrofo de más');
RAROS.forEach((t, i) => equipo({ action: 'update', sheet: '22_CONTACTOS', id: 'CT-' + i, data: { estado: t } }));
igual(RAROS.map((t, i) => { const r = lee('22_CONTACTOS', 'CT-' + i); return r.nombre === t && r.info === t && r.estado === t; }).every(Boolean), true, 'cambiar: el campo nuevo y los que ya estaban siguen iguales');
igual((equipo({ action: 'getAll', fresh: true }).data['22_CONTACTOS']).map(r => r.info), RAROS, 'la app recibe esos mismos textos al abrir');
igual(formulas, [], 'crear y cambiar: ningún texto entra como fórmula');

reset();
const f0 = new Date('2026-03-04T12:00:00Z');
hojas['10_FACTURAS'].filas.push(['F-0001', 'A-1', f0, 150.5, 'Normal', 'P', '', '', true, false, '']);
hojas['10_FACTURAS'].filas.push(['F-0002', 'A-2', f0, -20, '- ya guardado', "it's", '', '', false, true, '']);
igual([lee('10_FACTURAS', 'F-0001').fecha, lee('10_FACTURAS', 'F-0002').descripcion, lee('10_FACTURAS', 'F-0002').proveedor], ['2026-03-04', '- ya guardado', "it's"], 'lo que ya estaba guardado se lee igual');
equipo({ action: 'update', sheet: '10_FACTURAS', id: 'F-0002', data: { formato: 'PDF' } });
igual(hojas['10_FACTURAS'].filas[2].slice(3, 10), [-20, '- ya guardado', "it's", 'PDF', '', false, true], 'y sigue igual al cambiar otro campo: números y sí/no conservan su tipo');
igual(equipo({ action: 'create', sheet: '10_FACTURAS', data: { monto: -5.5, numero_factura: '-7', descripcion: 'a = b', es_global: false, entrega: { a: '=1' } } }).data, { created: true, id: 'F-0003' }, 'el número que sigue sale igual');
igual(hojas['10_FACTURAS'].filas[3].slice(0, 10), ['F-0003', -7, '', -5.5, 'a = b', '', '', '{"a":"=1"}', false, ''], 'números (también «-7» escrito), sí/no, objetos y textos normales entran como siempre');
igual(formulas, [], 'sin fórmulas');

/* el estado del proyecto y quién lo guardó */
const guarda = (id, v, extra, json) => api(Object.assign({ action: 'saveState', proyecto_id: id, version: v, json: JSON.stringify(json || { id }), por: '=1+1' }, extra));
const filaDe = id => hojas['31_ESTADO_PROYECTO'].filas.filter(r => r[0] === id)[0] || [];
reset();
hojas['02_DUENOS'].filas.push(ctx.SCHEMA['02_DUENOS'].map(c => ({ dueno_id: 'D-1', email: 'uno@ejemplo.com' })[c] || ''));
hojas['01_PROYECTOS'].filas.push(ctx.SCHEMA['01_PROYECTOS'].map(c => ({ proyecto_id: 'pA', dueno_id: 'D-1' })[c] || ''));
guarda('pA', 0, { session: 'admin' }, { id: 'pA', datosToken: 'llaveinventada1', nota: '=1' });
igual(filaDe('pA')[3], 'admin@ejemplo.com', '«por» es el correo de quien trae la sesión, no lo que manda la página');
igual(guarda('pA', 9, { session: 'admin' }).data.por, 'admin@ejemplo.com', 'y es lo que vuelve si otra persona guardó antes');
igual(JSON.parse(ctx.getStates('', ['pA']).estados[0].json).nota, '=1', 'el estado se lee completo e igual');
guarda('pA', 1, { session: 'dueno' }, { id: 'pA', datosToken: 'llaveinventada1' }); igual(filaDe('pA')[3], 'uno@ejemplo.com', 'el propietario en lo suyo: su correo');
guarda('pR', 0, { robot: ROBOT }); igual(filaDe('pR')[3], 'robot', 'la llave del robot: «robot»');
const cli = { k: 'llaveinventada1', datos: { nombre: '- Ana Inventada' } };
let r = guarda('DATOS-pA', 0, {}, cli); igual([r.ok, r.data && r.data.saved, filaDe('DATOS-pA')[3]], [true, true, 'cliente · enlace'], 'el formulario del cliente sigue guardando sin sesión: «cliente · enlace»');
r = guarda('DATOS-pA', 7, {}, cli).data || {}; igual([r.conflict, r.version, JSON.parse(r.json || '{}').datos.nombre, 'por' in r], [true, 1, '- Ana Inventada', false], 'con otra versión recibe lo guardado, sin «por»');
igual(guarda('DATOS-pA', 1, {}, { k: 'otrallave999' }).ok, false, 'con otra llave no guarda'); igual(formulas, [], 'el estado no deja fórmulas');

/* documentos, enlaces y cuentas */
reset();
r = ctx.docsCompartir_('p1', [{ archivo_id: 'a1', file_id: 'f1', nombre: '-1+plano.pdf', tipo: '=1', mime: '@x', peso: '+1 MB' }], 'admin@ejemplo.com');
ctx.docsCompartir_('p1', [{ archivo_id: 'a1', file_id: 'f1', nombre: '=dos.pdf' }], 'admin@ejemplo.com');
igual([r.documentos[0].nombre, r.documentos[0].peso, ctx.docsDe_(['p1']).map(d => d.nombre)], ['-1+plano.pdf', '+1 MB', ['=dos.pdf']], 'documentos: el nombre queda igual al compartir y al actualizar');
ctx.enlaceGuardar_('https://grow.spacioam.com/?p=1', ' =1'); igual(hojas['40_ENLACES'].filas[1][4], ' =1', 'enlaces cortos: quién lo creó, como texto');
r = ctx.secCuentas_({ guardar: [{ banco: '=Banco', tipo: '-', numero: '-012-345-678', nombre: '@Inventada' }] }).cuentas[0];
igual([r.banco, r.numero, r.nombre], ['=Banco', '012-345-678', '@Inventada'], 'cuentas: textos iguales y el número con sus ceros y guiones');
igual(formulas, [], 'documentos, enlaces y cuentas: sin fórmulas');
process.exit(fallo);
