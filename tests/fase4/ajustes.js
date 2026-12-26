// Bloque 3C: los ajustes de rutina hechos en dos dispositivos se combinan; si chocan, se pregunta.
const L = require('./comun'); const { test, assert, sql, logueado, espera, sinErrores, listo, abrir } = L;
const plan = u => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '{}');
const enviado = async p => { await espera(1000); await p.waitForFunction(() => /Guardado en tu cuenta|por revisar/.test(document.querySelector('#saveState').textContent), null, { timeout: 10000 }); };
const ajustar = (p, patch, i = 0) => p.evaluate(([patch, i]) => window.forjaAplicar({ d: 1, i, ej: window.forjaRutina().dias[0].ej[i].id, patch }), [patch, i]);
const poner = (c, k, v, base) => c.api({ semana: 0, gen: 0, plan: { over_set: { [k]: v }, base_over: { [k]: base ?? null } } });

test('J1 cambios en campos distintos del mismo ejercicio se combinan', async () => {
  const { u, c } = await logueado();
  await poner(c, '1|0', { n: 4 }); const r = await poner(c, '1|0', { reps: '10' });
  assert(!r.json.conflictos_plan && r.json.notas_actuales['1|0'].n === 4 && r.json.notas_actuales['1|0'].reps === '10', JSON.stringify(r.json));
  assert(plan(u).over['1|0'].n === 4 && plan(u).over['1|0'].reps === '10', JSON.stringify(plan(u).over));
});
test('J2 el mismo campo con valores distintos es un conflicto y la cuenta no se pisa', async () => {
  const { u, c } = await logueado();
  await poner(c, '1|0', { n: 4 }); const r = await poner(c, '1|0', { n: 5 });
  assert(r.json.conflictos_plan && r.json.conflictos_plan['1|0'].n === 4 && plan(u).over['1|0'].n === 4, JSON.stringify(r.json));
});
test('J3 quitar un ajuste que el otro dispositivo cambió se pregunta; quitar uno intacto, no', async () => {
  const { u, c } = await logueado();
  await poner(c, '1|0', { n: 4 });
  let r = await c.api({ semana: 0, gen: 0, plan: { over_del: ['1|0'], base_over: { '1|0': { n: 3 } } } });
  assert(r.json.conflictos_plan && plan(u).over['1|0'].n === 4, JSON.stringify(r.json));
  r = await c.api({ semana: 0, gen: 0, plan: { over_del: ['1|0'], base_over: { '1|0': { n: 4 } } } });
  assert(!r.json.conflictos_plan && !plan(u).over['1|0'], JSON.stringify([r.json, plan(u).over]));
});
test('J4 el perfil de entrenamiento y las decisiones sobre sugerencias también se combinan o se preguntan', async () => {
  const { u, c } = await logueado();
  await poner(c, 'motor', { nivel: 'avanzado' }); await poner(c, 'motor', { dias: 4 });
  assert(plan(u).over.motor.nivel === 'avanzado' && plan(u).over.motor.dias === 4, JSON.stringify(plan(u).over));
  await poner(c, 'dec|press-banca-inclinado', { a: 'aceptada', kg: 60 }); const r = await poner(c, 'dec|press-banca-inclinado', { a: 'rechazada', kg: 60 });
  assert(r.json.conflictos_plan['dec|press-banca-inclinado'].a === 'aceptada', JSON.stringify(r.json));
});
test('J5 en la app el ajuste en conflicto se muestra con palabras y se puede elegir', async () => {
  const u = L.nuevoUsuario(); const a = await abrir(u), b = await abrir(u);
  await ajustar(a.p, { n: 5 }); await enviado(a.p);
  await b.ctx.setOffline(true); await ajustar(b.p, { n: 2 }); await espera(800); await b.ctx.setOffline(false);
  const caja = b.p.locator('#conflictos'); await caja.locator('.panel').waitFor();
  const t = await caja.textContent(); assert(/Ajuste de rutina/.test(t) && /series: 5/.test(t) && /series: 2/.test(t), t);
  assert(plan(u).over['1|0'].n === 5);
  await caja.getByRole('button', { name: 'Usar la de este dispositivo' }).click(); await enviado(b.p);
  assert(plan(u).over['1|0'].n === 2 && !(await caja.isVisible()), JSON.stringify(plan(u).over));
  await b.p.reload(); await listo(b.p); assert(await b.p.evaluate(() => window.forjaRutina().dias[0].ej[0].series) === 2);
  for (const x of [a, b]) { sinErrores(x); await x.ctx.close(); }
});
test('J6 ajustes distintos en dos dispositivos quedan los dos sin preguntar', async () => {
  const u = L.nuevoUsuario(); const a = await abrir(u), b = await abrir(u);
  await ajustar(a.p, { n: 5 }); await enviado(a.p);
  await ajustar(b.p, { reps: '12' }); await enviado(b.p);
  const o = plan(u).over['1|0']; assert(o.n === 5 && o.reps === '12', JSON.stringify(o));
  assert(!(await b.p.locator('#conflictos').isVisible()) && await b.p.evaluate(() => window.forjaRutina().dias[0].ej[0].series) === 5, 'no muestra lo del otro');
  for (const x of [a, b]) { sinErrores(x); await x.ctx.close(); }
});
