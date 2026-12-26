// Fase 7G: la versión de un solo archivo (tools/dist/forja.html) con el almacén de Claude simulado.
// Comprueba que alimentación, descanso y ajustes se guardan en la cuenta, siguen en otro dispositivo y no pisan lo anterior.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head><body>' + fs.readFileSync(path.join(__dirname, '../../tools/dist/forja.html'), 'utf8') + '</body></html>';
const docs = new Map(), assert = (c, m) => { if (!c) throw new Error(m || 'falló'); }, espera = ms => new Promise(r => setTimeout(r, ms)), U = 'data/users/ficticio';
let caido = false, nav, B, mal = 0;
const falsa = () => { const doc = ruta => { if (ruta.split('/').length % 2) throw new Error('ruta de documento no válida: ' + ruta); return { get: async () => { const d = await window.__lee(ruta); return { exists: !!d, data: () => JSON.parse(d) }; }, set: d => window.__pone(ruta, JSON.stringify(d)) }; };
  window.claude = { use: async q => q === 'db' ? { doc } : q === 'user' ? { id: async () => 'ficticio' } : null }; };
const abre = async () => { const c = await nav.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
  await p.exposeFunction('__lee', async r => { await espera(15); return docs.get(r) || null; }); await p.exposeFunction('__pone', async (r, d) => { if (caido) throw new Error('sin servicio'); assert(d.length < 9e5, 'documento demasiado grande: ' + r); docs.set(r, d); });
  await p.addInitScript(falsa); await p.goto(B); await p.waitForFunction(() => /Guardado en tu cuenta/.test(document.querySelector('#saveState').textContent)); await espera(400); return { c, p, errs, ir: async h => { await p.evaluate(h => { location.hash = h; }, h); await espera(500); } }; };
const j = r => JSON.parse(JSON.parse(docs.get(U + '/' + r)).json), mes = new Date().toLocaleDateString('sv').slice(0, 7);
const test = async (n, f) => { try { await f(); console.log('ok   ' + n); } catch (e) { mal++; console.log('FAIL ' + n + '  ·  ' + (e.stack || e).slice(0, 700)); } };
(async () => {
  const s = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html); }); await new Promise(r => s.listen(0, r)); B = 'http://localhost:' + s.address().port + '/'; nav = await chromium.launch();
  docs.set(U + '/semana-1', JSON.stringify({ json: JSON.stringify({ '1|0|0': { kg: '80', r: '8', ok: true } }), updatedAt: 1 })); const previo = docs.get(U + '/semana-1');
  const bt = (p, z, n, o) => p.locator(z).getByRole('button', Object.assign({ name: n }, o || {})), N = '#nutriBody';
  await test('CL1 activar y anotar una comida la guarda en la cuenta, y se ve en otro dispositivo', async () => {
    const x = await abre(), p = x.p; await x.ir('nutricion'); await p.check('#mod-si-nutri'); await bt(p, N, 'Activar').click(); await bt(p, N, 'Añadir a comida').click(); await p.fill('#nuBusca', 'nopal coc'); await p.locator('.nu-lista .nu-item').first().click(); await p.fill('#nuCant', '1'); await bt(p, N, 'Añadir', { exact: true }).click(); await espera(1600);
    assert(docs.has(U + '/mod-nutri') && j('mod-nutri').si === 1 && j('mod-nutri').meses.includes(mes) && Object.keys(j('mod-nutri-' + mes)).length === 1, [...docs.keys()].join()); assert(!x.errs.length, x.errs.join()); await x.c.close();
    const y = await abre(); await y.ir('nutricion'); assert(await y.p.locator('.nu-comida .nu-item').count() === 1, 'no aparece en el otro dispositivo'); assert(!y.errs.length, y.errs.join()); await y.c.close(); });
  await test('CL2 si la cuenta no responde se avisa, y el siguiente cambio sube los dos', async () => {
    const x = await abre(), p = x.p, pon = async q => { await bt(p, N, 'Añadir a cena').click(); await p.fill('#nuBusca', q); await p.locator('.nu-lista .nu-item').first().click(); await p.fill('#nuCant', '1'); await bt(p, N, 'Añadir', { exact: true }).click(); await espera(1500); }; await x.ir('nutricion'); caido = true; await pon('jicama'); assert(/No se pudo guardar/.test(await p.locator('#saveState').textContent())); caido = false; await pon('nopal coc');
    assert(Object.keys(j('mod-nutri-' + mes)).length === 3, JSON.stringify(j('mod-nutri-' + mes))); await x.c.close(); });
  await test('CL3 descanso y orden del inicio también se guardan; las series anteriores no cambian', async () => {
    const x = await abre(), p = x.p; await x.ir('descanso'); await p.check('#mod-si-desc'); await bt(p, '#descansoBody', 'Activar').click(); await espera(900); assert(j('mod-desc').si === 1); await x.ir('evolucion'); assert(!/undefined|NaN/.test(await p.locator('#evolucion').innerText())); await x.ir('inicio'); assert(docs.get(U + '/semana-1') === previo, 'cambió lo registrado'); assert(!x.errs.length, x.errs.join()); await x.c.close(); });
  await test('CL4 borrar el módulo vacía la cuenta y no vuelve al abrir en otro sitio', async () => {
    const x = await abre(), p = x.p; await x.ir('nutricion'); await bt(p, N, 'Objetivos y ajustes').click(); await bt(p, N, 'Borrar estos datos').click(); await espera(300); assert(j('mod-nutri').si === 1, 'borró con un solo toque'); await bt(p, N, 'Toca otra vez para borrarlos').click(); await espera(1500); assert(j('mod-nutri').si === 0 && !Object.keys(j('mod-nutri-' + mes)).length, docs.get(U + '/mod-nutri')); await x.c.close(); const y = await abre(); await y.ir('nutricion'); assert(await y.p.locator('#mod-si-nutri').count() === 1, 'sigue activo'); await y.c.close(); });
  await nav.close(); s.close(); console.log(`\n${4 - mal}/4 pruebas pasan`); process.exit(mal ? 1 : 0);
})();
