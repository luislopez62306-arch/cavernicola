// No es una prueba: capturas de la fase 6B con datos ficticios, y medida del desbordamiento horizontal.
// Uso: DESTINO=/ruta IA_PORT=8193 MAIN=$PWD/tests/fase6b/capturas.js bash tests/run-fase1b.sh
const L = require('../fase4/comun'); const { test, sql, espera, listo, abrir, B, entrada, clave, fs, assert } = L;
require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
const DEST = process.env.DESTINO || 'docs/fase-6b/capturas', ANCHOS = (process.env.ANCHOS || '320,375,390,430,1280').split(',').map(Number), TEMAS = (process.env.TEMAS || 'dark,light').split(',');
const hace = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); let medidas = 0; const anchas = [];
async function foto(p, n, o) { const d = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); medidas++; if (d[0] > d[1]) anchas.push(n + ' ' + d); await p.screenshot(Object.assign({ path: `${DEST}/${n}.png` }, o)); }
const ir = async (p, h, sel) => { await p.evaluate(h => { location.hash = h; scrollTo(0, 0); }, h); await espera(350); if (sel) { await p.locator(sel).first().evaluate(e => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -90); }); await espera(150); } };
test('capturas', async () => {
  fs.mkdirSync(DEST, { recursive: true }); const u = L.nuevoUsuario();
  for (let i = 1; i <= 7; i++) sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(hace(i * 5)), JSON.stringify(entrada(hace(i * 5), { s: [[60, 8, 1], [60, 8, 1], [60, 7, 1]] })), '2026-01-01 00:00:00']);
  sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 1, ?, ?)', [u.id, JSON.stringify({ '1|0|0': { kg: '60', reps: '8', ok: true, f: hace(5), ej: L.E1 } }), '2026-01-01 00:00:00']);
  const x = await abrir(Object.assign(u, { vistas: true })), p = x.p; await p.emulateMedia({ reducedMotion: 'reduce' });
  for (const a of ANCHOS) for (const t of TEMAS) { const n = '-' + a + '-' + t;
    await p.setViewportSize({ width: a, height: a > 900 ? 860 : 844 }); await p.goto(B + 'app.php'); await listo(p); await p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; }, t);
    await ir(p, 'programas'); await foto(p, 'programas' + n); await p.locator('.pg-item').nth(13).click(); await ir(p, 'programas', '#progDetalle'); await foto(p, 'programa-detalle' + n); await ir(p, 'programas', '#progDetalle .sem-vista'); await foto(p, 'programa-semana' + n);
    if (await p.locator('#progDetalle details').count()) { await p.locator('#progDetalle details summary').first().click(); await ir(p, 'programas', '#progDetalle details'); await foto(p, 'comparacion' + n); }
    await ir(p, 'generador'); await foto(p, 'generador' + n); await p.locator('.gen-mas summary').first().click(); await ir(p, 'generador', '.gen-mas'); await foto(p, 'generador-opciones' + n); await ir(p, 'perfil'); await foto(p, 'cuestionario' + n);
    await ir(p, 'plan', '.adaptar'); await p.locator('.adaptar summary').click(); await p.locator('.adaptar').getByRole('button', { name: '30 min' }).click(); await ir(p, 'plan', '.adaptar'); await foto(p, 'menos-tiempo' + n);
    await p.locator('.ocupado summary').first().click(); await ir(p, 'plan', '.ocupado'); await foto(p, 'ocupado' + n); await ir(p, 'recomendaciones'); await foto(p, 'cambios' + n); await ir(p, 'hoy', '.reorg'); await foto(p, 'reorganizar' + n);
    await ir(p, 'biblioteca'); await p.fill('#biblioteca input', 'remo'); await p.locator('#biblioteca .bib-item, #bibLista button').first().click(); await ir(p, 'biblioteca', '#bibFicha'); await foto(p, 'ejercicio' + n);
    await p.goto(B + 'generador.php'); await foto(p, 'servidor-generador' + n); }
  await p.getByRole('button', { name: 'Generar rutina' }).click(); await p.getByText('Rutina guardada en tu historial.').waitFor();
  for (const a of ANCHOS) { await p.setViewportSize({ width: a, height: 860 }); await foto(p, 'servidor-rutina-' + a, { fullPage: true }); }
  console.log(`${medidas} pantallas medidas en ${ANCHOS.join(', ')} px; ${anchas.length} con desbordamiento ${anchas.join(' | ')}`); assert(!anchas.length, anchas.join(' | ')); L.sinErrores(x); await x.ctx.close();
});
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
