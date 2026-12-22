// C. Cansancio y agujetas bajo la autorización de recuperación; revocar y datos pendientes.
const L = require('./comun'); const { test, assert, sql, logueado, espera, clave, entrada, fechaN, sinErrores, listo } = L;
const permitir = u => sql("INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, 'recuperacion', '1', 1, ?)", [u.id, L.fecha()]);
const over = u => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '{}').over || {};
const marcas = u => sql('SELECT datos FROM entrenos WHERE usuario_id = ? ORDER BY clave', [u.id]).map(f => JSON.parse(f.datos).c);
const cuentaAccion = async (c, accion) => c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion, acepto: '1' });
const k1 = clave(fechaN(1));
const poner = async c => { const d = await c.leer(); const a = await c.api({ semana: 0, gen: d.gen, plan: { over_set: { 'ready|1|1': 'mal' } } }); const b = await c.api({ hist: { [k1]: entrada(fechaN(1), { c: 1 }) } }); return [a, b]; };
const serie = async p => { const card = p.locator('#exList .ex').first(); await card.locator('input[aria-label$="kilos"]').first().fill('60'); await card.locator('input[aria-label$="repeticiones"]').first().fill('9'); await card.locator('.tick').first().click(); };
const cansado = p => p.getByRole('button', { name: 'Cansado o con agujetas' });
const series = p => p.locator('#exList .ex').first().locator('.set').count();
const enviado = async p => { await espera(900); await listo(p); };

test('C1 sin autorización el servidor no guarda el cansancio, ni en el plan ni en el historial', async () => {
  const { u, c } = await logueado(); const [a] = await poner(c);
  assert(a.json.sin_permiso_recup === true, JSON.stringify(a.json)); assert(!('ready|1|1' in over(u)), 'guardó la respuesta');
  assert(marcas(u).join() === '0', 'guardó la marca de cansancio: ' + marcas(u));
});
test('C2 al retirar la autorización deja de mostrarse y usarse, sin borrar lo guardado', async () => {
  const { u, c } = await logueado(); permitir(u); await poner(c); assert(over(u)['ready|1|1'] === 'mal' && marcas(u).join() === '1');
  await cuentaAccion(c, 'recup_no'); const d = await c.leer();
  assert(!('ready|1|1' in (d.progreso.w0?.over || {})) && d.hist[k1].c === 0, 'se sigue entregando: ' + JSON.stringify([d.progreso.w0?.over, d.hist[k1].c]));
  await c.api({ hist: { [k1]: entrada(fechaN(1), { c: 0, s: [[70, 8, 1]] }) } });
  assert(over(u)['ready|1|1'] === 'mal' && marcas(u).join() === '1', 'se perdió lo guardado');
});
test('C3 borrar las respuestas quita el cansancio del plan, del historial y de las copias', async () => {
  const { u, c } = await logueado(); permitir(u); await poner(c);
  const d = await c.leer(); await c.api({ reset: true, rid: 'copiafase3aaaa', gen: d.gen, semanas: {}, plan: { over: { 'ready|1|1': 'mal' } }, recup: true });
  assert(sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id]).some(f => f.datos.includes('ready|')), 'la copia no lo tenía');
  await cuentaAccion(c, 'recup_borrar');
  const todo = JSON.stringify([over(u), sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id])]);
  assert(!todo.includes('ready|') && marcas(u).join() === '0', 'queda: ' + marcas(u) + ' ' + todo.slice(0, 200));
  assert(sql('SELECT datos FROM entrenos WHERE usuario_id = ?', [u.id]).length === 1, 'borró la sesión de entrenamiento');
});
test('C4 en la app sin autorización «Cansado» ajusta la sesión de hoy pero no se guarda', async () => {
  const u = L.nuevoUsuario(), a = await L.abrir(u), p = a.p; const antes = await series(p);
  await cansado(p).click(); await enviado(p);
  assert(await series(p) < antes || (await p.locator('.ready-msg').textContent()).includes('quitamos'), 'no ajustó');
  assert(/no se guarda/i.test(await p.locator('.ready').textContent()), 'no avisa de que no se guarda');
  await serie(p); await enviado(p);
  assert(!Object.keys(over(u)).some(k => k.startsWith('ready|')) && marcas(u).join() === '0', JSON.stringify([over(u), marcas(u)]));
  assert(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('ready|'), 'quedó en el dispositivo');
  await p.reload(); await listo(p); assert((await cansado(p).getAttribute('aria-pressed')) === 'false'); sinErrores(a); await a.ctx.close();
});
test('C5 con autorización se guarda y sigue ahí al recargar', async () => {
  const u = L.nuevoUsuario(); permitir(u); const a = await L.abrir(u), p = a.p;
  await cansado(p).click(); await enviado(p); await serie(p); await enviado(p); await p.reload(); await listo(p);
  assert((await cansado(p).getAttribute('aria-pressed')) === 'true' && over(u)['ready|1|1'] === 'mal' && marcas(u).join() === '1', JSON.stringify([over(u), marcas(u)])); sinErrores(a); await a.ctx.close();
});
test('C6 si se borra en otro dispositivo, lo pendiente sin enviar no vuelve a la cuenta', async () => {
  const u = L.nuevoUsuario(); permitir(u); const a = await L.abrir(u), p = a.p;
  await a.ctx.setOffline(true); await cansado(p).click(); await serie(p); await espera(900);
  assert((await p.evaluate(id => localStorage.getItem('rir-pend-' + id), u.id)).includes('ready|'), 'no estaba pendiente');
  const c = new L.Cliente(); await c.entrar(u.email, u.pw); await cuentaAccion(c, 'recup_borrar');
  await a.ctx.setOffline(false); await p.reload(); await espera(2500);
  assert(!Object.keys(over(u)).some(k => k.startsWith('ready|')), 'volvió: ' + JSON.stringify(over(u)));
  assert(marcas(u).every(m => m === 0), 'volvió la marca: ' + marcas(u));
  const local = await p.evaluate(() => JSON.stringify(localStorage)); assert(!/ready\|1\|1/.test(local), 'quedó en el dispositivo: ' + local.slice(0, 300)); await a.ctx.close();
});
test('C7 retirar la autorización con cambios sin enviar: el entrenamiento llega, las respuestas no', async () => {
  const u = L.nuevoUsuario(); permitir(u); const a = await L.abrir(u), p = a.p;
  await a.ctx.setOffline(true); await cansado(p).click(); await serie(p); await espera(900);
  const c = new L.Cliente(); await c.entrar(u.email, u.pw); await cuentaAccion(c, 'recup_no');
  await a.ctx.setOffline(false); await p.reload(); await listo(p); await espera(2500);
  assert(!Object.keys(over(u)).some(k => k.startsWith('ready|')), 'se guardó la respuesta: ' + JSON.stringify(over(u)));
  assert(marcas(u).length === 1 && marcas(u)[0] === 0, 'sesión o marca: ' + marcas(u));
  const s = JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 1', [u.id])[0].datos)['1|0|0']; assert(s && s.ok && s.kg === '60', 'se perdió la serie pendiente'); await a.ctx.close();
});
test('C8 borrar los datos de salud con cambios sin enviar: no vuelven medidas ni molestias, sí las series', async () => {
  const u = L.nuevoUsuario(); permitir(u); L.consentir(u); const a = await L.abrir(u), p = a.p;
  await a.ctx.setOffline(true); await p.fill('#bw', '81.5'); await p.getByRole('button', { name: 'Guardar medición' }).click(); await cansado(p).click(); await serie(p); await espera(900);
  assert((await p.evaluate(id => localStorage.getItem('rir-pend-' + id), u.id)).includes('81.5'), 'la medida no estaba pendiente');
  const c = new L.Cliente(); await c.entrar(u.email, u.pw); await cuentaAccion(c, 'salud_borrar');
  await a.ctx.setOffline(false); await p.reload(); await p.waitForSelector('#recuperar .panel'); await espera(1500);
  // El borrado reinicia la versión del registro: las series pendientes se ofrecen para recuperarlas, sin la medida
  const caja = await p.locator('#recuperar').textContent(); assert(/kg × 9/.test(caja) && !/Medición/.test(caja), caja);
  await p.locator('#recuperar').getByRole('button', { name: 'Añadir a mi registro' }).click(); await enviado(p);
  const s = JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 1', [u.id])[0]?.datos || '{}')['1|0|0']; assert(s && s.kg === '60', 'no se recuperó la serie');
  const plan = sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '';
  assert(!plan.includes('81.5') && !plan.includes('ready|') && marcas(u).every(m => m === 0), 'volvió: ' + plan.slice(0, 200));
  const local = await p.evaluate(() => JSON.stringify(localStorage)); assert(!local.includes('81.5'), 'la medida sigue en el dispositivo');
  assert(marcas(u).length === 1, 'se perdió la sesión'); await a.ctx.close();
});
