/* Al mandar un contrato desde Grow: primero se guarda en Docs, y el correo y la pantalla llevan el folio que asignó el servidor.
   Al quedar firmado: la copia va a los firmantes, con la contraparte en copia oculta, y si no salió se dice.
   Corre docs-grow.jsx con dobles, sin red.   node .github/folio-docs.js */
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
  /* la copia firmada */
  const ciclo = src.slice(src.indexOf('async function cerrarCiclo('), src.indexOf('function GrowContratos('));
  const cierra = async (o = {}) => { const avisos = [], correos = [], c = { window: { SpacioSync: { push: async () => o.guarda || { doc: { ok: true } }, archivar: async () => ({ ok: true }), fileName: () => 'c.pdf',
      correo: async (t, d, x) => { correos.push([t, x]); if (o.cae) throw new Error('x'); return o.correo || { ok: true }; } }, pdfFirmadoBase64: async () => { if (o.sinPdf) throw new Error('pdf'); return 'eHg='; } }, Promise, Object };
    vm.createContext(c); vm.runInContext(ciclo + ';this.cerrar = cerrarCiclo;', c);
    const d = { estado: o.estado || 'firmado', firmantes: [{ email: 'ana@prueba.test' }, { email: 'eva@prueba.test' }], contraparteEmail: 'jefa@prueba.test' }, r = await c.cerrar(d, t => avisos.push(t)); await new Promise(s => setTimeout(s, 5)); return { r, avisos, x: (correos[0] || [])[1] || {}, n: correos.length }; };
  r = await cierra(); ok(r.r === true && r.n === 1 && r.x.to === 'ana@prueba.test,eva@prueba.test' && r.x.bcc === 'jefa@prueba.test' && r.x.pdfBase64 && !r.avisos.length, 'la copia va solo a los firmantes, con la contraparte en copia oculta');
  r = await cierra({ sinPdf: true }); ok(r.n === 1 && r.x.to === 'ana@prueba.test,eva@prueba.test' && !r.x.pdfBase64, 'sin PDF sale igual, a los mismos');
  for (const o of [{ correo: { ok: false, error: 'session' } }, { cae: true }]) { r = await cierra(o); ok(r.r === true && r.n === 1 && /quedó firmado, pero la copia por correo no salió/.test(r.avisos.join()), 'si la copia no salió, lo dice, y la firma sigue guardada'); }
  r = await cierra({ guarda: { doc: { ok: false } } }); ok(r.r === false && !r.n, 'si la firma no se guardó, no sale copia'); r = await cierra({ estado: 'parcial' }); ok(r.r === true && !r.n && !r.avisos.length, 'si falta alguien, todavía no');
  process.exit(fallo);
})();
