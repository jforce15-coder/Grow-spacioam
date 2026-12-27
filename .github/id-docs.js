/* Los contratos que nacen en Grow llevan un id largo y al azar, igual que en Docs. Sin red.   node .github/id-docs.js */
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
let fallo = 0;
for (const f of ['docs-store.js', 'assets/app/7041c34b-d130-406a-9a0b-6e003bf98010.js']) {
  const ls = {}, w = { crypto: crypto.webcrypto };
  vm.runInNewContext(fs.readFileSync(f, 'utf8'), { window: w, Uint8Array, setTimeout, console, localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } } });
  const ids = Array.from({ length: 100 }, () => w.Docs.create({ tipo: 'cohosting', firmantes: [{ nombre: 'Ana', email: 'ana@prueba.test' }] }).id);
  const bien = ids.every(i => /^d[0-9a-z]{24}$/.test(i)) && new Set(ids).size === 100;
  console.log((bien ? '✓ ' : '::error::') + f + ': ids de 25 caracteres, sin repetir'); if (!bien) fallo = 1;
}
process.exit(fallo);
