// Bloque 3C: las mediciones tienen su propia tabla, con tope explícito y páginas. Nada se recorta en silencio.
const L = require('./comun'); const { test, assert, sql, logueado, conAjustes, consentir, espera, sinErrores, listo, abrir, cli, APP } = L;
const fecha = i => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
const serie = (n, desde = 0) => Array.from({ length: n }, (_, i) => ({ d: fecha(desde + i), kg: 70 + (i % 10) / 10 }));
const filas = u => sql('SELECT fecha, datos FROM mediciones WHERE usuario_id = ? ORDER BY fecha', [u.id]);
const plan = u => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '{}');
const get = async (c, q = '') => JSON.parse((await c.req('api/progreso.php' + q)).text);
const conPermiso = async () => { const x = await logueado(); consentir(x.u); return x; };

test('Y1 se guardan todas las mediciones y la app las pide por páginas', async () => {
  const { u, c } = await conPermiso();
  const r = await c.api({ semana: 0, gen: 0, plan: { body_set: serie(200) } });
  assert(r.status === 200 && filas(u).length === 200, 'guardadas: ' + filas(u).length);
  await conAjustes({ mediciones_pagina: 50 }, async () => {
    let d = await get(c); let todas = d.progreso.w0.body;
    assert(todas.length === 50 && todas[49].d === fecha(199) && d.body_total === 200 && d.body_antes, JSON.stringify([todas.length, d.body_total, d.body_antes]));
    for (let antes = d.body_antes; antes;) { d = await get(c, '?body_antes=' + antes); todas = d.body.concat(todas); antes = d.body_antes; }
    assert(todas.length === 200 && todas[0].d === fecha(0) && new Set(todas.map(m => m.d)).size === 200, 'páginas: ' + todas.length);
  });
});
test('Y2 al llegar al tope se avisa de cuáles no entraron y se pueden seguir corrigiendo las que hay', async () => {
  const { u, c } = await conPermiso();
  await conAjustes({ mediciones_max: 10 }, async () => {
    const r = await c.api({ semana: 0, gen: 0, plan: { body_set: serie(12) } });
    assert(filas(u).length === 10 && JSON.stringify(r.json.mediciones_rechazadas) === JSON.stringify([fecha(10), fecha(11)]), JSON.stringify(r.json));
    const c2 = await c.api({ semana: 0, gen: 0, plan: { body_set: [{ d: fecha(0), kg: 99 }] } });
    assert(!c2.json.mediciones_rechazadas && JSON.parse(filas(u)[0].datos).kg === 99, JSON.stringify(c2.json));
  });
});
test('Y3 las mediciones que ya estaban en el plan pasan a la tabla sin perder ninguna', async () => {
  const { u, c } = await conPermiso();
  sql('DELETE FROM progreso WHERE usuario_id = ?', [u.id]);
  sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 0, ?, ?)', [u.id, JSON.stringify({ custom: null, over: { 'nota|1|1': { t: 'x' } }, body: serie(3) }), '2026-01-01 00:00:00']);
  const d = await get(c); assert(d.progreso.w0.body.length === 3 && d.progreso.w0.over['nota|1|1'].t === 'x', JSON.stringify(d.progreso.w0));
  assert(filas(u).length === 3 && !(plan(u).body || []).length, 'no se movieron: ' + filas(u).length);
  await c.api({ semana: 0, gen: 0, plan: { body_del: [fecha(1)] } }); assert(filas(u).length === 2);
});
test('Y4 sin permiso no se muestran, se cuentan, y borrar los datos de salud las elimina también de las copias', async () => {
  const { u, c } = await logueado();
  sql('INSERT INTO mediciones (usuario_id, fecha, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, fecha(0), JSON.stringify({ d: fecha(0), kg: 70 }), '2026-01-01 00:00:00']);
  let d = await get(c); assert(d.body_guardadas === 1 && !(d.progreso.w0?.body || []).length, JSON.stringify(d));
  const r = await c.api({ semana: 0, gen: 0, plan: { body_set: serie(2, 5) } }); assert(r.json.sin_consentimiento && filas(u).length === 1);
  let q = await get(c, '?body_antes=9999-12-31'); assert(!(q.body || []).length, 'se sirvió sin permiso');
  const exr = await c.form('exportar.php', { csrf: await c.csrf('cuenta.php') }); assert(exr.text.startsWith('{'), exr.status + ' ' + exr.text.slice(0, 600));
  const ex = JSON.parse(exr.text); assert(ex.mediciones.length === 1, 'la exportación no las trae');
  await c.api({ reset: true, gen: 0, rid: 'aaaaaaaa1', semanas: {}, plan: { custom: null, over: {}, body: [] } });
  assert(filas(u).length === 1, 'un reinicio sin permiso las tocó');
  await c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion: 'salud_borrar', acepto: '1' });
  assert(filas(u).length === 0, 'siguen en la tabla');
  assert(sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id]).every(f => !f.datos.includes('"kg":70')), 'quedan en las copias');
});
test('Y5 al importar datos con permiso se reemplazan y las anteriores quedan en la copia recuperable', async () => {
  const { u, c } = await conPermiso();
  await c.api({ semana: 1, gen: 0, sets: { '1|0|0': { kg: '50', r: '8', ok: true } } });
  await c.api({ semana: 0, gen: 0, plan: { body_set: serie(4) } });
  const r = await c.api({ reset: true, gen: 0, rid: 'bbbbbbbb1', salud: true, semanas: {}, plan: { custom: null, over: {}, body: serie(2, 100) } });
  assert(r.status === 200 && filas(u).map(f => f.fecha).join() === [fecha(100), fecha(101)].join(), JSON.stringify(filas(u)));
  const copia = JSON.parse(sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id])[0].datos);
  assert(copia.w0.body.length === 4, 'la copia no las tiene: ' + JSON.stringify(copia.w0));
  const id = sql('SELECT id FROM progreso_historial WHERE usuario_id = ?', [u.id])[0].id;
  const rec = await cli([APP + '/bin/recuperar.php', u.email, String(id)]); assert(rec.code === 0, rec.out + rec.err);
  assert(filas(u).length === 4, 'no volvieron: ' + filas(u).length);
});
test('Y6 antes de volver a la versión anterior se pueden devolver al plan', async () => {
  const { u, c } = await conPermiso(); await c.api({ semana: 0, gen: 0, plan: { body_set: serie(200) } });
  const r = await cli([APP + '/bin/mediciones.php', 'a-plan']); assert(r.code === 0, r.out + r.err);
  assert(plan(u).body.length === 150 && plan(u).body[149].d === fecha(199) && filas(u).length === 200, 'plan: ' + plan(u).body?.length);
});
test('Y7 en la app se cargan todas las páginas, la tabla se pagina y lo que no cabe se queda con aviso', async () => {
  const u = L.nuevoUsuario(); consentir(u);
  for (const m of serie(24)) sql('INSERT INTO mediciones (usuario_id, fecha, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, m.d, JSON.stringify(m), '2026-01-01 00:00:00']);
  await conAjustes({ mediciones_pagina: 10, mediciones_max: 24 }, async () => {
    const x = await abrir(u); await x.p.locator('#tt-peso').click();
    const tabla = x.p.locator('#toolBody table.mtbl tr');
    assert(await x.p.locator('#toolBody').getByText('24', { exact: true }).count() === 1, 'no cargó todas');
    assert(await tabla.count() === 11, 'filas: ' + await tabla.count());
    const sig = x.p.locator('#toolBody').getByRole('button', { name: 'Anteriores' }); await sig.click(); await sig.click();
    assert(await tabla.count() === 5 && (await tabla.last().textContent()).includes(fecha(0)) && await sig.isDisabled(), 'última página: ' + await tabla.count());
    await x.p.fill('#bw', '82'); await x.p.locator('#toolBody').getByRole('button', { name: 'Guardar medición' }).click();
    await x.p.locator('#medLleno').waitFor(); await espera(500);
    assert(/1 medición/.test(await x.p.locator('#medLleno').textContent()), await x.p.locator('#medLleno').textContent());
    assert(filas(u).length === 24, 'se guardó de más');
    await x.p.reload(); await espera(1500); await x.p.locator('#medLleno').waitFor();
    assert(await x.p.evaluate(uid => Object.keys(JSON.parse(localStorage.getItem('rir-pend-' + uid)).body).length, u.id) === 1, 'se perdió lo pendiente');
    sinErrores(x); await x.ctx.close();
  });
});
