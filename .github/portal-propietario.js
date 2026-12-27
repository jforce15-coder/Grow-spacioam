/* Prueba del portal del propietario (assets/app/plantilla.html), con los bloques de la página tal como están escritos y un servidor de
   mentira. Lo que tiene que cumplirse siempre: un depósito aparece solo con su comprobante guardado; las fotos de inspiración quedan
   con su dirección de Drive; «firmado» se dice cuando el servidor lo confirma; y con dos propietarios se sabe quién falta.
   node .github/portal-propietario.js */
const fs = require('fs'), path = require('path');
const pag = fs.readFileSync(path.join(__dirname, '..', 'assets', 'app', 'plantilla.html'), 'utf8');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), copia = x => JSON.parse(JSON.stringify(x)), espera = () => new Promise(r => setTimeout(r, 5));
const dentro = (d, h) => { const i = pag.indexOf(d), j = pag.indexOf(h, i); return i < 0 || j < 0 ? '' : pag.slice(i, j); };
const metodo = (nombre, args) => new Function(...args, dentro('\n  ' + nombre + '(' + args.join(', ') + ') {', '\n  }\n').split('{').slice(1).join('{'));
const YO = 'uno@ejemplo.com', firmantes = () => [{ nombre: 'Dos', rol: 'Propietario', correo: 'dos@ejemplo.com', firmado: false }, { nombre: 'Uno', rol: 'Propietario', correo: YO, firmado: false }, { nombre: 'Spacio AM', rol: 'Administrador', firmado: false }];
const proyecto = o => Object.assign({ id: 'pA', nombre: 'A', edificio: 'Torre A', apto: '101', brief: { texto: 'x', fotos: [] }, presupuesto: { id: 'pr1', depositos: [] }, contrato: { estado: 'enviado', firmantes: firmantes() } }, o);
function pagina(p, o) {
  const y = Object.assign({ state: { uEmail: YO, rol: 'dueno', proyectos: [copia(p)], depMonto: '', fis: {}, mf: {} }, avisos: [], llego: [], sube: () => 'https://drive.google.com/file/d/x' + y.llego.length + '/view', guarda: () => ({ version: 2 }),
    setState(x, f) { Object.assign(y.state, typeof x === 'function' ? x(y.state) : x); if (f) f(); }, avisar: t => y.avisos.push(t), q: n => 'Q' + n, dcMotivo: m => m, firmas: 0, persistirFirma: () => { y.firmas++; }, programarGuardado() {}, limpiarParaNube: x => x, encolar() {},
    comprimirFotos: a => Promise.resolve([...a].map(f => 'data:image/jpeg;base64,' + f.name)), __dirty: { pA: new Set(['contrato']) }, __guardando: {}, invalidarCache() {},
    upProy(id, fn) { y.state.proyectos = y.state.proyectos.map(x => x.id === id ? fn(copia(x)) : x); },
    api: (a, d) => { y.llego.push([a, d]); return Promise.resolve().then(() => a === 'getStates' ? { estados: [{ json: JSON.stringify(p) }] } : a === 'saveState' ? y.guarda(d) : null); },
    apiUpload: (data, name, carpeta) => { y.llego.push(['uploadFile', { name, carpeta }]); return Promise.resolve(y.sube(data)); } }, o);
  y.esSpacioAM = pag.includes('\n  esSpacioAM(f)') ? new Function('f', pag.match(/\n  esSpacioAM\(f\) \{(.*)\}\n/)[1]) : () => false;
  for (const [n, a] of [['miFirma', ['fs', 'correo']], ['firmarMia', ['pp', 'correo']], ['guardarEstado', ['pid']], ['combinar', ['remoto', 'local', 'tocadas']]]) y[n] = metodo(n, a);
  y.p = () => y.state.proyectos[0];
  y.vals = () => { const vals = { dProy: { presTotalN: 1000 } }, bloque = (d, h) => new Function('vals', 's', 'pDue', dentro(d, h)).call(y, vals, y.state, y.p());
    bloque('    vals.depMonto = s.depMonto;', '    vals.fis = s.fis;'); bloque('    vals.subirInspiracion =', '    vals.enviarBrief ='); bloque(pag.includes('    const ctFs =') ? '    const ctFs =' : '    vals.dPuedeFirmar =', '\n    /* El aviso de firma sale'); bloque('    vals.confirmarFirma =', '    return vals;'); return vals; };
  return y;
}
const archivo = (...n) => ({ target: { files: n.map(name => ({ name, type: 'image/jpeg' })), value: 'x' } });
(async () => {
  /* depósitos */
  let y = pagina(proyecto()); y.state.depMonto = '400'; await y.vals().subirComprobante(archivo('a.jpg'));
  ok(y.llego.length === 1 && /06 Comprobantes$/.test(y.llego[0][1].carpeta) && igual([y.p().presupuesto.depositos[0].monto, y.p().presupuesto.depositos[0].url, y.p().presupuesto.depositos[0].verificado], [400, 'https://drive.google.com/file/d/x1/view', false]) && y.state.depMonto === '', 'el comprobante se sube y el depósito queda con él, por verificar');
  y = pagina(proyecto(), { sube: () => null }); y.state.depMonto = '400'; await y.vals().subirComprobante(archivo('a.jpg'));
  ok(!y.p().presupuesto.depositos.length && /no se guardó/.test(y.vals().depError || '') && y.state.depMonto === '400' && !y.avisos.length, 'si no se guardó, lo dice, no agrega el depósito y deja el monto para intentar otra vez');
  y = pagina(proyecto({ presupuesto: { depositos: Array(20).fill({ monto: 1 }) } })); y.state.depMonto = '4'; (y.vals().elegirComprobante || (() => {}))(); ok(/ya tiene 20/.test(y.avisos[0] || ''), 'con 20 comprobantes ya no pide otro');
  /* fotos */
  y = pagina(proyecto()); y.vals().subirInspiracion(archivo('a', 'b')); await espera();
  ok(igual(y.p().brief.fotos, ['https://drive.google.com/file/d/x1/view', 'https://drive.google.com/file/d/x2/view']) && y.llego.every(x => x[1].carpeta === 'Visitas/Torre A/General'), 'las fotos quedan con su dirección de Drive: siguen ahí al recargar');
  y = pagina(proyecto(), { sube: d => /b$/.test(d) ? null : 'https://drive.google.com/a' }); y.vals().subirInspiracion(archivo('a', 'b')); await espera();
  ok(y.p().brief.fotos.length === 1 && y.vals().inspFallo && /1 imagen no subió/.test(y.vals().inspNota), 'la que no subió no se da por guardada y se puede intentar otra vez'); y.sube = () => 'https://drive.google.com/b'; if (y.vals().inspReintentar) y.vals().inspReintentar(); await espera();
  ok(igual(y.p().brief.fotos, ['https://drive.google.com/a', 'https://drive.google.com/b']) && !y.vals().inspFallo, 'y al intentar otra vez entra solo esa');
  /* la firma */
  const firma = async o => { const y = pagina(proyecto(), o); y.vals().confirmarFirma(); const antes = y.avisos.slice(); y.guardarEstado('pA'); await espera(); return { y, antes, dijo: y.avisos.slice(antes.length).join(' ') }; };
  let r = await firma(); ok(igual(r.y.p().contrato.firmantes.map(f => !!f.firmado), [false, true, false]) && r.y.p().contrato.estado === 'enviado' && /Tu firma quedó\. Falta la del otro propietario/.test(r.dijo) && r.y.firmas === 1, 'el segundo propietario firma lo suyo y se le dice que falta la del otro');
  ok(!/firmado|quedó/i.test(r.antes.join(' ')), 'antes de que el servidor responda, no dice que quedó');
  const uno = proyecto(); uno.contrato.firmantes.shift(); y = pagina(uno); y.vals().confirmarFirma(); y.guardarEstado('pA'); await espera(); ok(y.p().contrato.estado === 'firmado' && y.p().contrato.firmantes.every(f => f.firmado) && /Contrato firmado/.test(y.avisos.join(' ')), 'con un propietario, su firma cierra el contrato');
  r = await firma({ guarda: () => { throw new Error('Error: Tu firma no quedó: este contrato no está listo para firmar.'); } });
  ok(!r.y.p().contrato.firmantes.some(f => f.firmado) && /Tu firma no quedó/.test(r.dijo) && !/Contrato firmado|Tu firma quedó\./.test(r.y.avisos.join(' ')) && !r.y.firmas && !r.y.__dirty.pA.has('contrato'), 'si el servidor no la guarda, lo dice y el contrato vuelve a como estaba');
  r = await firma({ guarda: () => { throw new Error('sin conexión'); } }); ok(!/Contrato firmado|Tu firma quedó\./.test(r.y.avisos.join(' ')) && !r.y.firmas && r.y.__dirty.pA.has('contrato'), 'sin conexión no dice que quedó, y se vuelve a intentar'); Object.values(r.y.__timers || {}).forEach(clearTimeout);
  const puede = c => pagina(proyecto({ contrato: Object.assign({ estado: 'enviado', firmantes: firmantes() }, c) })).vals().dPuedeFirmar, ya = firmantes(); ya[1].firmado = true; const falto = firmantes(); falto[0].firmado = true;
  ok(puede() && puede({ firmantes: falto }) && !puede({ firmantes: ya }) && !puede({ estado: 'anulado' }) && !puede({ estado: 'datos' }) && !puede({ firmantes: firmantes().slice(0, 1).concat({ nombre: 'Tres', correo: 'tres@ejemplo.com' }) }), '«Firmar» sale a cada propietario para su firma, y solo si falta');
  /* dos propietarios con el mismo correo, o sin él */
  const mismo = () => [{ nombre: 'Uno', rol: 'Propietario', correo: YO, firmado: false }, { nombre: 'Una', rol: 'Propietario', correo: YO, firmado: false }, firmantes()[2]];
  y = pagina(proyecto({ contrato: { estado: 'enviado', firmantes: mismo() } })); y.vals().confirmarFirma(); y.guardarEstado('pA'); await espera();
  const va = y.p().contrato.firmantes.map(f => !!f.firmado), sigue = y.vals(); ok(igual(va, [true, false, false]) && sigue.dPuedeFirmar && y.miFirma(y.p().contrato.firmantes, YO) === 1, 'con el mismo correo firma el primero que falta, y «Firmar» sigue para el otro');
  ok(!puede({ firmantes: mismo().map(f => Object.assign(f, { correo: '' })) }), 'con varios propietarios sin correo, «Firmar» no sale');
  { const consolida = metodo('contratoConsolidado', ['p']), c = n => { global.window = { Docs: { all: () => [{ categoria: 'Co-hosting', estado: 'parcial', proyectoId: 'pA', firmantes: [0, 1].map(i => ({ email: YO, nombre: 'x', firma: i < n ? { ts: 1 } : null })) }] } }; const r = consolida.call(pagina(proyecto(), { __ctFix: { pA: 1 } }), proyecto({ contrato: { estado: 'enviado', firmantes: mismo() } })); delete global.window; return r; };
    ok(igual(c(1).firmantes.map(f => !!f.firmado), [true, false, false]) && c(1).falta === 'Una' && c(2).estado === 'firmado', 'una firma del documento cuenta por un solo propietario'); }
  /* quién falta, y lo verificado */
  ok(/Falta la firma de " \+ c\.falta/.test(pag) && /depsRecibido = [^\n]*filter\(d => d\.verificado\)/.test(pag) && /depTot = deps\.filter\(d => d\.verificado\)/.test(pag), 'el estado dice quién falta, y solo lo verificado cuenta como recibido');
  process.exit(fallo);
})().catch(e => { console.log('::error::' + (e && e.stack || e)); process.exit(1); });
