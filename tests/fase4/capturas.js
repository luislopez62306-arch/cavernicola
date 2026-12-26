// No es una prueba: genera las capturas de la entrega con datos ficticios.
// Uso: DESTINO=/ruta IA_PORT=8193 MAIN=tests/fase4/capturas.js PORT=8190 STRIPE_PORT=8192 bash tests/run-fase1b.sh
const L = require('./comun'); const { test, sql, espera, listo, abrir, B, entrada, clave, fs } = L;
require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
const DEST = process.env.DESTINO || 'docs/fase-4-5/capturas';
const hace = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const guardar = (u, f, s, extra) => sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(f), JSON.stringify(entrada(f, Object.assign({ s }, extra))), '2026-01-01 00:00:00']);
const VISTAS = ['hoy', 'plan', 'progreso', 'metas', 'biblioteca', 'calendario', 'recomendaciones', 'coach', 'perfil', 'mas'];
const assert = require('assert');
const ANCHOS = (process.env.ANCHOS || '320,375,390,430,1280').split(',').map(Number);
const TEMAS = (process.env.TEMAS || 'dark,light').split(',');
// Además de capturar, mide que ninguna pantalla se desplace en horizontal.
let medidas = 0; const anchas = [];
async function foto(p, archivo, opciones) {
  const d = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]); medidas++;
  if (d[0] > d[1]) anchas.push(`${archivo}: ${d[0]} > ${d[1]}`);
  await p.screenshot(Object.assign({ path: `${DEST}/${archivo}.png` }, opciones));
}
test('capturas', async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const u = L.nuevoUsuario(); [[21, 57.5], [14, 60], [7, 62.5], [2, 62.5]].forEach(([d, kg]) => guardar(u, hace(d), [[kg, 8, 2], [kg, 8, 2], [kg, 7, 1]]));
  const x = await abrir(Object.assign(u, { vistas: true })); await x.p.emulateMedia({ reducedMotion: 'reduce' });
  for (const ancho of ANCHOS) for (const tema of TEMAS) {
    await x.p.setViewportSize({ width: ancho, height: ancho > 900 ? 860 : 780 });
    await x.p.goto(B + 'app.php'); await listo(x.p); await x.p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; }, tema); await espera(500);
    for (const v of VISTAS) { await x.p.evaluate(h => { location.hash = h; window.scrollTo(0, 0); }, v); await espera(450); await foto(x.p, `${v}-${ancho}-${tema}`); }
    await x.p.evaluate(() => { location.hash = 'hoy'; }); await espera(300);
    await x.p.locator('#hoy').getByRole('button', { name: /entrenamiento/ }).click(); await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click(); await espera(400);
    await foto(x.p, `enfoque-${ancho}-${tema}`); await x.p.getByRole('button', { name: 'Salir del modo enfocado' }).click();
  }
  await x.ctx.close();
});
test('capturas de planes, cuenta y administración', async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const a = L.nuevoUsuario(), b = L.nuevoUsuario({ plan: 'pro' });
  await L.cli([L.APP + '/bin/admin.php', 'conceder', a.email]);
  const ahora = Math.floor(Date.now() / 1000);
  sql("INSERT INTO pagos (id, tipo, usuario_id, importe, moneda, creado) VALUES ('in_demo', 'cobro', ?, 950, 'usd', ?)", [b.id, ahora]);
  sql("INSERT INTO incidencias (titulo, severidad, estado, notas, creada, actualizada) VALUES ('El correo de confirmación tarda', 'media', 'abierta', 'Ejemplo ficticio', '2026-12-01 09:00:00', '2026-12-01 09:00:00')");
  sql("INSERT INTO alertas (codigo, clave, detalle, veces, primera, ultima) VALUES ('copia_antigua', 'demo', 'La última copia tiene más de dos días (ejemplo ficticio)', 1, '2026-12-01 09:00:00', '2026-12-01 09:00:00')");
  sql('UPDATE usuarios SET stripe_customer = ?, stripe_sub = ?, stripe_estado = ?, plan = ?, pro_hasta = ? WHERE id = ?', ['cus_demo', 'sub_demo', 'active', 'pro', '2030-01-01 00:00:00', a.id]);
  const x = await abrir(a); await x.p.emulateMedia({ reducedMotion: 'reduce' });
  const paginas = [['planes', 'planes.php'], ['cuenta', 'cuenta.php'], ['generador', 'generador.php'], ...['resumen', 'usuarios', 'pagos', 'ia', 'sistema', 'incidencias', 'auditoria'].map(s => ['admin-' + s, 'admin.php?s=' + s])];
  for (const ancho of ANCHOS) for (const tema of TEMAS) for (const [n, ruta] of paginas) {
    await x.p.setViewportSize({ width: ancho, height: ancho > 900 ? 860 : 780 });
    await x.p.goto(B + ruta); await x.p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; }, tema); await espera(350);
    if (n === 'cuenta') await x.p.locator('#suscripcion').scrollIntoViewIfNeeded();
    await foto(x.p, `${n}-${ancho}-${tema}`);
  }
  await x.ctx.close();
  const y = await abrir(Object.assign(L.nuevoUsuario(), { vistas: true })); await y.p.emulateMedia({ reducedMotion: 'reduce' });
  for (const ancho of ANCHOS) for (const tema of TEMAS) {
    await y.p.setViewportSize({ width: ancho, height: ancho > 900 ? 860 : 780 });
    await y.p.goto(B + 'app.php'); await listo(y.p); await y.p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; location.hash = 'hoy'; }, tema); await espera(500);
    await foto(y.p, `inicio-nuevo-${ancho}-${tema}`, { fullPage: true });
  }
  await y.ctx.close();
});
test('ninguna pantalla capturada se desplaza en horizontal', async () => {
  console.log(`${medidas} pantallas medidas en ${ANCHOS.join(', ')} px; ${anchas.length} con desbordamiento`);
  assert(medidas > 0 && !anchas.length, anchas.join('; '));
});
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
