/* Al mandar un contrato desde Grow: primero se guarda en Docs, y el correo y la pantalla llevan el folio que asignó el servidor.
   Corre el send de docs-grow.jsx con dobles, sin red.   node .github/folio-docs.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const w = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/app/5b6a6069-1e09-4b09-8bc3-3ee189589570.js'), 'utf8'), { window: w });
const src = w.__DOCS_SRC['docs-grow.jsx'], m = /const send = async \(\) => \{[\s\S]*?\n  \};\n/.exec(src);
async function manda(guardar, correo) {
  const pasos = [], docs = {}, F = { create: p => (docs.d1 = Object.assign({ id: 'd1', folio: 'SAM-000128', estado: 'enviado' }, p)), update: (id, fn) => (docs[id] = fn(Object.assign({}, docs[id]))) };
  const SpacioSync = { push: async (a, d) => { pasos.push(a); await 0; return a === 'crear' ? guardar(d) : { ok: true }; }, correo: async (t, d) => { pasos.push('correo ' + d.folio); return correo || { ok: true }; } };
  let error = '', visto = null; const c = { window: { Docs: F, SpacioSync }, setBusy() {}, setError: t => { error = t; }, onSent: d => { visto = d.folio; }, f1: { nombre: 'Ana', email: 'ana@prueba.test' }, f2: null, data: {}, edits: {}, tipo: 'cohosting', mensaje: '', proyecto: null, propiedad: '', Date, Promise, Object };
  vm.createContext(c); await vm.runInContext('(async () => {' + m[0] + ' await send(); })()', c); return { pasos: pasos.join(' · '), error, visto, folio: docs.d1.folio, estado: docs.d1.estado }; }
(async () => {
  let r = await manda(() => ({ ok: true, doc: { ok: true, folio: 'SAM-000131' } })); ok(r.pasos === 'crear · correo SAM-000131' && r.visto === 'SAM-000131' && r.folio === 'SAM-000131', 'folio tomado: correo, pantalla y copia local llevan el del servidor → ' + JSON.stringify(r));
  r = await manda(() => ({ ok: true, doc: { ok: true } })); ok(r.pasos === 'crear · correo SAM-000128' && r.visto === 'SAM-000128', 'si el servidor no dice folio, queda el que tenía');
  r = await manda(() => ({ ok: false, contrato: { ok: false }, doc: { ok: true, folio: 'SAM-000128' } })); ok(r.visto === 'SAM-000128', 'si solo falla la fila, el documento ya está guardado y el correo sale');
  for (const f of [() => ({ ok: false, doc: { ok: false, error: 'sin red' } }), () => ({ ok: false }), () => { throw new Error('sin red'); }]) { r = await manda(f); ok(!/correo/.test(r.pasos) && r.visto === null && r.estado === 'borrador' && r.error, 'si no se guardó, no sale correo y lo dice → ' + r.error); }
  r = await manda(() => ({ ok: true, doc: { ok: true, folio: 'SAM-000131' } }), { ok: false, error: 'sin cupo' }); ok(r.visto === null && r.estado === 'borrador' && r.folio === 'SAM-000131', 'si el correo no sale, queda en borrador con su folio');
  process.exit(fallo);
})();
