// No es una prueba: capturas de la fase 7 con datos ficticios, y medida del desbordamiento horizontal.
// Uso: DESTINO=/ruta IA_PORT=8193 MAIN=$PWD/tests/fase7/capturas.js bash tests/run-fase1b.sh        ANCHOS=390 TEMAS=dark para una parte
const L = require('../fase4/comun'); const { test, sql, fecha, espera, listo, abrir, B, entrada, clave, fs, assert } = L;
require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
const DEST = process.env.DESTINO || 'docs/fase-7/capturas', ANCHOS = (process.env.ANCHOS || '320,375,390,430,1280').split(',').map(Number), TEMAS = (process.env.TEMAS || 'dark,light').split(',');
const hace = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); let medidas = 0; const anchas = [];
const X = { hace, async foto(p, n, o) { const d = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); medidas++; if (d[0] > d[1]) anchas.push(n + ' ' + d); await p.screenshot(Object.assign({ path: `${DEST}/${n}.png` }, o)); },
  async ir(p, h, sel) { await p.evaluate(h => { location.hash = h; scrollTo(0, 0); }, h); await espera(400); if (sel) { await p.locator(sel).first().evaluate(e => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -90); }); await espera(150); } } };
test('capturas', async () => {
  fs.mkdirSync(DEST, { recursive: true }); const u = L.nuevoUsuario(), partes = fs.readdirSync(__dirname).filter(f => /^foto-.*\.js$/.test(f)).sort().map(f => require('./' + f)).filter(p => !process.env.PARTE || process.env.PARTE.split(',').includes(p.nombre));
  for (let i = 1; i <= 7; i++) sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(hace(i * 5)), JSON.stringify(entrada(hace(i * 5), { s: [[80 - i * 1.5, 8, 1], [80 - i * 1.5, 8, 1], [80 - i * 1.5, 7, 1]] })), fecha()]);
  for (const p of partes) if (p.semilla) await p.semilla(u, L, X);
  const x = await abrir(Object.assign(u, { vistas: true })), p = x.p; await p.emulateMedia({ reducedMotion: 'reduce' });
  for (const a of ANCHOS) for (const t of TEMAS) { await p.setViewportSize({ width: a, height: a > 900 ? 860 : 844 }); await p.goto(B + 'app.php'); await listo(p); await p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; }, t);
    for (const q of partes) await q.fotos(p, '-' + a + '-' + t, X, L, u); }
  console.log(`${medidas} pantallas medidas en ${ANCHOS.join(', ')} px; ${anchas.length} con desbordamiento ${anchas.join(' | ')}`); assert(!anchas.length, anchas.join(' | ')); L.sinErrores(x); await x.ctx.close();
});
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
