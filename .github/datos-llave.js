/* Prueba con dobles: el formulario «datos del cliente» pasa sin sesión solo con la llave guardada en el proyecto
   (datosClientePasa_ en apps-script/Código.js). La llave la crea y la guarda el servidor cuando el equipo pide los datos
   (datosLlaveDe_): la que llega en un envío nunca queda como la del proyecto. Y lo que sube: foto o PDF, 30 al día.
   node .github/datos-llave.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const hoy = new Date().toISOString().slice(0, 10), viejo = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);

function caja(filas) {
  const est = {}; Object.keys(filas).forEach(id => { est[id] = { v: 1, json: JSON.stringify(filas[id]) }; });
  const guardados = [];
  const props = {}, ctx = { console, JSON, Date, Math, String, Number, Object, Array, RegExp, Error,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    Session: { getScriptTimeZone: () => 'America/Guatemala' }, CacheService: { getScriptCache: () => ({ remove() {}, get() { return null; }, put() {} }) },
    Utilities: { getUuid: () => '0a1b2c3d-0a1b-4c3d-8a1b-0a1b2c3d4e5f', formatDate: () => ctx.HOY || '2026-12-27', base64Decode: x => { if (/[^A-Za-z0-9+/=]/.test(x)) throw new Error('no'); return Array.from(Buffer.from(x, 'base64')).map(n => n > 127 ? n - 256 : n); } }, SpreadsheetApp: {}, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'Código.js'), 'utf8'), ctx, { filename: 'Código.js' });
  vm.runInContext(fs.readFileSync(path.join(DIR, 'alcance.js'), 'utf8'), ctx, { filename: 'alcance.js' });
  ctx.getStates = (since, ids) => ({ estados: (ids && ids.length ? ids : Object.keys(est)).filter(id => est[id]).map(id => ({ proyecto_id: id, version: est[id].v, actualizado: hoy + 'T10:00:00Z', json: est[id].json })) });
  ctx.saveState = (id, v, json, por) => { if (!est[id]) { est[id] = { v: 1, json }; return { saved: true, version: 1 }; } if (+v !== est[id].v) return { conflict: true, version: est[id].v }; est[id] = { v: est[id].v + 1, json }; guardados.push({ id, por }); return { saved: true, version: est[id].v }; };
  ctx.cacheDrop_ = () => {};
  const pasa = (pid, k) => ctx.datosClientePasa_({ action: 'saveState', proyecto_id: 'DATOS-' + pid, json: JSON.stringify({ k, datos: { nombre: 'X' } }) });
  const sube = (pid, k) => ctx.datosClientePasa_({ action: 'uploadFile', proyecto_id: pid, k, b64: 'eA==', subfolder: 'Propiedades/Casa/00 Datos del cliente' });
  return { ctx, est, guardados, pasa, sube, J: id => JSON.parse(est[id].json) };
}

{ const c = caja({ p1: { nombre: 'Casa', creado: viejo, datosToken: 'acqik7qpi55z' } });
  ok(c.pasa('p1', 'acqik7qpi55z') === true, 'con llave guardada: pasa la correcta');
  ok(c.pasa('p1', 'otrallave123') === false, 'con llave guardada: otra llave no pasa'); }
{ const c = caja({ pn: { nombre: 'Casa', creado: hoy, etapa: 'contrato' }, pv: { nombre: 'Viejo', creado: viejo } });
  ok(!c.pasa('pn', 'llaveprimera1') && !c.sube('pn', 'llaveprimera1') && !c.pasa('pv', 'llaveprimera1') && !c.J('pn').datosToken && !c.guardados.length, 'proyecto sin llave guardada: la que llega no pasa ni se queda');
  const l = c.ctx.datosLlaveDe_ ? c.ctx.datosLlaveDe_('pn', 'equipo') : {};
  ok(l.nueva === true && /^[a-z0-9]{24}$/.test(l.llave) && c.J('pn').datosToken === l.llave && c.J('pn').etapa === 'contrato', 'al pedir los datos, el servidor crea la llave y la guarda sin tocar lo demás');
  ok(c.pasa('pn', l.llave) && c.sube('pn', l.llave) && !c.pasa('pn', 'llaveprimera1'), 'con ese enlace el cliente manda sus datos y sus documentos; con el viejo, no');
  ok(c.ctx.datosLlaveDe_ && JSON.stringify(c.ctx.datosLlaveDe_('pn', 'equipo')) === JSON.stringify({ llave: l.llave, nueva: false }) && c.guardados.length === 1, 'abrirlo otra vez da el mismo enlace'); }
{ const c = caja({ pd: { nombre: 'Con datos', creado: viejo }, 'DATOS-pd': { k: 'llavedeantes1', datos: {} } });
  ok(!c.pasa('pd', 'otrallave123') && c.ctx.datosLlaveDe_ && c.ctx.datosLlaveDe_('pd', 'equipo').llave === 'llavedeantes1' && c.pasa('pd', 'llavedeantes1'), 'si el cliente ya mandó sus datos, sigue con su mismo enlace'); }
{ const c = caja({ a: { creado: hoy, datosSolicitado: 'x' }, b: { creado: viejo }, c: { creado: hoy, datosToken: 'acqik7qpi55z' }, d: { creado: hoy }, 'DATOS-d': { k: 'x' }, e: { creado: hoy, etapa: 'descartado' } });
  ok(c.ctx.datosSinLlave_ && JSON.stringify(c.ctx.datosSinLlave_()) === JSON.stringify({ sin_llave: 2, solicitados: 1, recientes: 1 }), 'cuántos proyectos están sin llave se sabe solo con cifras');
  ok(/datosLlave: 1/.test(String(fs.readFileSync(path.join(DIR, 'Código.js'))).match(/ALC_SOLO_EQUIPO_ = .*/)[0]), 'crear la llave y contar son solo del equipo'); }
{ /* lo que sube: imagen o PDF de verdad, y un tope al día por proyecto */
  const c = caja({ p1: { nombre: 'Casa', datosToken: 'acqik7qpi55z' } }), rev = c.ctx.datosArchivo_ || (() => 'no existe'), b = t => Buffer.from(t, 'latin1').toString('base64');
  const va = (b64, id) => { const p = { proyecto_id: id || 'p1', b64, mime: 'text/html', name: 'x.html' }, m = rev(p); return m || p.mime; };
  ok(va('data:image/jpeg;base64,' + b('\xff\xd8\xff\xe0resto')) === 'image/jpeg' && va(b('\x89PNG\r\n')) === 'image/png' && va(b('%PDF-1.7 x')) === 'application/pdf' && va(b('RIFF1234WEBPVP8 ')) === 'image/webp' && va(b('\0\0\0\x18ftypheic')) === 'image/heic', 'fotos y PDF pasan, y el tipo lo dice el archivo');
  ok(['<html>', '<svg xmlns', 'MZ\x90', '', 'x%PDF-'].every(t => va(b(t)) === 'Solo se puede subir una foto o un PDF.') && va('%%%') === 'Solo se puede subir una foto o un PDF.', 'cualquier otro archivo no, con el motivo');
  ok(/menos de 8 MB/.test(va('A'.repeat(12000001))), 'uno muy pesado tampoco');
  const png = b('\x89PNG\r\n'); for (let i = 0; i < 25; i++) va(png);
  ok(/^Hoy ya se subieron 30 archivos/.test(va(png)) && va(png, 'p2') === 'image/png', 'hasta 30 al día por proyecto, sin frenar a los demás');
  c.ctx.HOY = '2026-12-28'; ok(va(png) === 'image/png', 'y al día siguiente vuelve a cero'); }
{ const c = caja({ pr: { nombre: 'Raro', creado: hoy } });
  ok(c.pasa('pr', 'a b<script>') === false && c.pasa('pr', '') === false, 'una llave con forma rara o vacía no pasa'); }
{ const c = caja({ p808: { nombre: 'Casa', creado: hoy, datosToken: 'llaveprimera1' } });
  ok(c.ctx.datosClientePasa_({ action: 'saveState', proyecto_id: 'p808', json: JSON.stringify({ k: 'llaveprimera1' }) }) === false, 'sin el prefijo DATOS- no pasa (no toca el proyecto)'); }
/* Los documentos suben con la misma llave que los datos: los enlaces ya mandados sirven igual */
{ const c = caja({ p1: { nombre: 'Casa', creado: viejo, datosToken: 'acqik7qpi55z' } });
  ok(c.sube('p1', 'acqik7qpi55z') === true && c.sube('p1', 'otrallave123') === false && c.sube('p1', '') === false && c.sube('', 'acqik7qpi55z') === false, 'subir un documento pide la llave del enlace'); }
{ const c = caja({ p3: { nombre: 'Casa', creado: viejo, datosToken: 'acqik7qpi55z' }, 'DATOS-p3': { k: 'acqik7qpi55z', datos: {} } });
  ok(c.sube('p3', 'acqik7qpi55z') === true && c.pasa('p3', 'acqik7qpi55z') === true, 'quien ya mandó sus datos puede volver a su enlace y corregir');
  ok(c.sube('DATOS-p3', 'llaveprimera1') === false && c.pasa('DATOS-p3', 'llaveprimera1') === false && !c.J('DATOS-p3').datosToken, 'la fila de los datos no recibe llave'); }
/* La página manda esa llave: la saca del enlace, así que un enlace viejo la lleva */
{ const pag = fs.readFileSync(path.join(DIR, '..', 'assets', 'app', 'plantilla.html'), 'utf8');
  const fn = (re, ...a) => { const m = pag.match(re); return new Function(...a, m[2]); };
  const abre = fn(/\n  (abrirDatosCliente)\(q\) \{\n([\s\S]*?)\n  \}\n/, 'q'), up = pag.match(/\n  apiUpload\(([^)]*)\) \{([\s\S]*?)\n  \}\n/), apiUpload = new Function(...up[1].split(',').map(x => x.trim()), up[2]);
  const manda = pag.match(/this\.apiUpload\(data, k \+[^\n]*?\)\)\n/)[0].trim().replace(/\)$/, '');
  const enviado = [], pagina = { state: {}, setState(x) { Object.assign(this.state, typeof x === 'function' ? x(this.state) : x); }, DC_VACIO: () => ({}), unb64u: () => '{"p":"Casa"}', api(a, b) { enviado.push([a, b]); return Promise.resolve({}); }, apiUpload };
  global.localStorage = { getItem: () => null };
  abre.call(pagina, new URLSearchParams('datos=p1&k=acqik7qpi55z&c=x'));
  new Function('data', 'k', 'file', 'ctx', manda).call(pagina, 'data:image/jpeg;base64,eA==', 'dpiFrente', { name: 'a.jpg' }, pagina.state.dcCtx);
  const u = enviado.filter(x => x[0] === 'uploadFile')[0][1], c = caja({ p1: { nombre: 'Casa', creado: viejo, datosToken: 'acqik7qpi55z' } });
  ok(u.k === 'acqik7qpi55z' && u.proyecto_id === 'p1' && c.ctx.datosClientePasa_(Object.assign({ action: 'uploadFile' }, u)) === true, 'la página sube el documento con la llave de su enlace y el servidor lo recibe'); }
/* «Solicitar datos» en la página: muestra el enlace con la llave del servidor y avisa si el de antes dejó de servir */
(async () => {
  const pag = fs.readFileSync(path.join(DIR, '..', 'assets', 'app', 'plantilla.html'), 'utf8'), m = pag.match(/\n  pedirLlave\(pid\) \{([\s\S]*?)\n  \}\n/);
  const c = caja({ p1: { creado: hoy, datosSolicitado: 'x' } }), pagina = { state: { modal: 'pedirDatos', proyectos: [{ id: 'p1', datosSolicitado: 'x', datosToken: 'llavedepantalla1' }] }, setState(x) { Object.assign(this.state, x); }, upProy(id, fn) { this.state.proyectos = this.state.proyectos.map(p => p.id === id ? fn(Object.assign({}, p)) : p); },
    api: (a, d) => Promise.resolve(a === 'datosLlave' ? JSON.parse(JSON.stringify(c.ctx.datosLlaveDe_(d.proyecto_id, 'equipo'))) : {}) };
  if (m) { new Function('pid', m[1]).call(pagina, 'p1'); await new Promise(r => setTimeout(r, 5)); }
  const p = pagina.state.proyectos[0]; ok(!!m && p.datosToken === c.J('p1').datosToken && pagina.__tokNube.p1 === p.datosToken && /ya no sirve/.test(pagina.state.pdAviso), 'la página usa la llave del servidor y avisa que el enlace de antes ya no sirve');
  process.exit(fallo);
})();
