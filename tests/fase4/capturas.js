// No es una prueba: genera las capturas de la entrega con datos ficticios.
// Uso: DESTINO=/ruta IA_PORT=8193 MAIN=tests/fase4/capturas.js PORT=8190 STRIPE_PORT=8192 bash tests/run-fase1b.sh
const L = require('./comun'); const { test, sql, espera, listo, abrir, B, entrada, clave, fs } = L;
require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
const DEST = process.env.DESTINO || 'docs/fase-4-5/capturas';
const hace = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const guardar = (u, f, s, extra) => sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(f), JSON.stringify(entrada(f, Object.assign({ s }, extra))), '2026-01-01 00:00:00']);
const VISTAS = ['hoy', 'plan', 'progreso', 'metas', 'biblioteca', 'calendario', 'recomendaciones', 'coach', 'mas'];
const ANCHOS = (process.env.ANCHOS || '320,375,390,430,1280').split(',').map(Number);
const TEMAS = (process.env.TEMAS || 'dark,light').split(',');
test('capturas', async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const u = L.nuevoUsuario(); [[21, 57.5], [14, 60], [7, 62.5], [2, 62.5]].forEach(([d, kg]) => guardar(u, hace(d), [[kg, 8, 2], [kg, 8, 2], [kg, 7, 1]]));
  const x = await abrir(Object.assign(u, { vistas: true })); await x.p.emulateMedia({ reducedMotion: 'reduce' });
  for (const ancho of ANCHOS) for (const tema of TEMAS) {
    await x.p.setViewportSize({ width: ancho, height: ancho > 900 ? 860 : 780 });
    await x.p.goto(B + 'app.php'); await listo(x.p); await x.p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; }, tema); await espera(500);
    for (const v of VISTAS) { await x.p.evaluate(h => { location.hash = h; window.scrollTo(0, 0); }, v); await espera(450); await x.p.screenshot({ path: `${DEST}/${v}-${ancho}-${tema}.png` }); }
    await x.p.evaluate(() => { location.hash = 'hoy'; }); await espera(300);
    await x.p.locator('#hoy').getByRole('button', { name: /entrenamiento/ }).click(); await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click(); await espera(400);
    await x.p.screenshot({ path: `${DEST}/enfoque-${ancho}-${tema}.png` }); await x.p.getByRole('button', { name: 'Salir del modo enfocado' }).click();
  }
  await x.ctx.close();
});
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
