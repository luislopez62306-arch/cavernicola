// H. Consentimiento para mediciones corporales y datos de salud.
const L = require('./lib'); const { test, assert, sql, nuevoUsuario, usuarioBD, Cliente, logueado, consentir, semanaBD, fecha, abrir, espera } = L;
const med = (d, kg) => ({ d, kg });
const guardarMedicionAntigua = u => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 0, ?, ?)', [u.id, JSON.stringify({ custom: null, over: {}, body: [med('2026-01-01', 70)] }), fecha()]);
// fase 4: viven en su tabla; las antiguas que aún no se han movido siguen dentro del plan
const cuerpo = u => [...new Set([...(semanaBD(u, 0).body || []).map(m => m.d), ...sql('SELECT fecha FROM mediciones WHERE usuario_id = ?', [u.id]).map(f => f.fecha)])].sort().join();
const enCuenta = async (c, accion, extra = {}) => c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion, ...extra });
const rutinas = u => sql('SELECT * FROM rutinas WHERE usuario_id = ?', [u.id]);
const generar = async (c, extra) => c.form('generador.php', { csrf: await c.csrf('generador.php'), modo: 'reglas', dias: '3', ...extra });

test('H1 sin autorización no se guardan medidas, y lo demás sí', async () => {
  const { u, c } = await logueado();
  const r = await c.api({ semana: 0, plan: { body_set: [med('2026-02-01', 70)], over_set: { 'nota|1|1': { t: 'ok' } } } });
  assert(r.status === 200 && r.json.sin_consentimiento === true, JSON.stringify(r.json));
  assert(cuerpo(u) === '' && semanaBD(u, 0).over['nota|1|1'], 'guardado: ' + JSON.stringify(semanaBD(u, 0)));
});
test('H2 lo que ya estaba guardado no se muestra sin autorización, pero tampoco se pierde', async () => {
  const { u, c } = await logueado(); guardarMedicionAntigua(u);
  const g = await c.leer(); assert(g.salud === false && g.progreso.w0.body.length === 0 && g.body_guardadas === 1, JSON.stringify(g));
  await c.api({ semana: 0, plan: { over_set: { x: 1 } } });
  await c.api({ reset: true, gen: 0, semanas: {}, plan: { custom: null, over: {}, body: [] } });
  assert(cuerpo(u) === '2026-01-01', 'se perdió: ' + cuerpo(u));
});
test('H3 al autorizar en Cuenta se ven y se pueden añadir', async () => {
  const { u, c } = await logueado(); guardarMedicionAntigua(u); await enCuenta(c, 'salud_si', { acepto: '1' });
  const g = await c.leer(); assert(g.salud === true && g.progreso.w0.body.length === 1, JSON.stringify(g));
  await c.api({ semana: 0, plan: { body_set: [med('2026-02-01', 71)] } }); assert(cuerpo(u) === '2026-01-01,2026-02-01', cuerpo(u));
});
test('H4 autorizar exige marcar la casilla y el token del formulario', async () => {
  const { u, c } = await logueado(); await enCuenta(c, 'salud_si');
  await c.form('cuenta.php', { accion: 'salud_si', acepto: '1' });
  assert(sql('SELECT * FROM consentimientos WHERE usuario_id = ?', [u.id]).length === 0, 'se registró sin casilla o sin token');
});
test('H5 retirar la autorización oculta sin borrar y deja constancia', async () => {
  const { u, c } = await logueado(); guardarMedicionAntigua(u); await enCuenta(c, 'salud_si', { acepto: '1' }); await enCuenta(c, 'salud_no');
  assert((await c.leer()).progreso.w0.body.length === 0 && cuerpo(u) === '2026-01-01');
  const h = sql('SELECT otorgado, version FROM consentimientos WHERE usuario_id = ? ORDER BY id', [u.id]);
  assert(h.length === 2 && Number(h[0].otorgado) === 1 && Number(h[1].otorgado) === 0 && h[0].version === '1', JSON.stringify(h));
});
test('H6 borrar mis datos de salud los quita también de las copias y rutinas, sin tocar el entrenamiento ni a otros', async () => {
  const { u, c } = await logueado(); const otro = nuevoUsuario(); guardarMedicionAntigua(u); guardarMedicionAntigua(otro); consentir(u);
  await c.api({ semana: 1, sets: { '1|0|0': { kg: '50', r: '8', ok: true } } });
  await c.api({ reset: true, gen: 0, salud: true, semanas: { w1: { '1|0|0': { kg: '50', r: '8', ok: true } } }, plan: { custom: null, over: {}, body: [med('2026-01-01', 70)] } });
  await generar(c, { les: 'rodilla' }); assert(/molestia/.test(rutinas(u)[0].datos), 'la prueba necesita una nota de lesión');
  const gen = Number(usuarioBD(u.id).gen);
  await enCuenta(c, 'salud_borrar', { acepto: '1' });
  assert(cuerpo(u) === '', 'quedan medidas');
  assert(!sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id]).some(h => h.datos.includes('2026-01-01')), 'quedan en el historial');
  const r = rutinas(u)[0]; assert(!/"les"/.test(r.parametros) && !/molestia/i.test(r.datos), "queda la lesión en la rutina");
  assert(semanaBD(u, 1)['1|0|0'], 'se borró el entrenamiento'); assert(cuerpo(otro) === '2026-01-01', 'se tocó otra cuenta');
  assert(Number(usuarioBD(u.id).gen) === gen + 1, 'un dispositivo atrasado podría volver a subirlas');
});
test('H7 el generador no usa una lesión sin autorización, ni gasta cupo', async () => {
  const { u, c } = await logueado();
  const r = await generar(c, { les: 'hombro' }); assert(/autoriza/i.test(r.text) && rutinas(u).length === 0, 'generó sin permiso');
  await generar(c, { les: 'hombro', consiente_salud: '1' });
  assert(rutinas(u).length === 1 && sql('SELECT otorgado FROM consentimientos WHERE usuario_id = ?', [u.id]).length === 1, 'no quedó registrada');
});
test('H8 un reinicio desde un dispositivo que no veía las medidas no las borra', async () => {
  const { u, c } = await logueado(); guardarMedicionAntigua(u); consentir(u);
  await c.api({ reset: true, gen: 0, salud: false, semanas: {}, plan: { custom: null, over: {}, body: [] } });
  assert(cuerpo(u) === '2026-01-01', 'borradas');
});
test('H9 la descarga de datos incluye las medidas guardadas y el historial de autorizaciones', async () => {
  const { u, c } = await logueado(); guardarMedicionAntigua(u); await enCuenta(c, 'salud_si', { acepto: '1' }); await enCuenta(c, 'salud_no');
  const r = await c.form('exportar.php', { csrf: await c.csrf('cuenta.php') }); const j = JSON.parse(r.text);
  assert(j.consentimientos.length === 2 && JSON.stringify(j.progreso).includes('2026-01-01'), r.text.slice(0, 300));
});
test('H10 en el navegador: sin autorizar no hay formulario de medidas; al autorizar aparece', async () => {
  const u = nuevoUsuario(); guardarMedicionAntigua(u); const a = await abrir(u);
  assert(await a.p.locator('#bw').count() === 0, 'hay formulario sin autorización');
  assert(/1 medici/.test(await a.p.textContent('#toolBody')) && await a.p.locator('#toolBody a[href="cuenta.php#salud"]').count() === 1, await a.p.textContent('#toolBody'));
  await a.p.goto(L.B + 'cuenta.php#salud'); await a.p.check('#salud input[name=acepto]'); await a.p.getByRole('button', { name: 'Autorizar' }).click();
  await a.p.goto(L.B + 'app.php'); await L.listo(a.p); await a.p.fill('#bw', '72'); await a.p.getByRole('button', { name: 'Guardar medición' }).click(); await espera(1800);
  assert(semanaBD(u, 0).body.length === 2, JSON.stringify(semanaBD(u, 0).body)); assert(!a.errores.length, a.errores.join()); await a.ctx.close();
});
test('H11 retirar la autorización oculta la molestia en las rutinas guardadas, sin borrarla', async () => {
  const { u, c } = await logueado(); await generar(c, { les: 'rodilla', consiente_salud: '1' });
  const ver = async () => (await c.req('rutina.php?id=' + rutinas(u)[0].id)).text;
  assert(/molestia en la rodilla/.test(await ver()), 'la prueba necesita la nota');
  await enCuenta(c, 'salud_no'); const oculta = await ver();
  assert(!/molestia en la rodilla/.test(oculta) && /ocult/i.test(oculta), 'sigue visible'); assert(/molestia en la rodilla/.test(rutinas(u)[0].datos), 'se borró');
  await enCuenta(c, 'salud_si', { acepto: '1' }); assert(/molestia en la rodilla/.test(await ver()), 'no volvió');
});
