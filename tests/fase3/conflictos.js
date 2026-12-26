// M. Dos dispositivos editan lo mismo: se combina lo que no choca y, si choca, se pregunta. Nada se pierde en silencio.
const L = require('./comun'); const { test, assert, sql, logueado, espera, sinErrores, listo, abrir } = L;
const semana = (u, w = 1) => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = ?', [u.id, w])[0]?.datos || '{}');
const plan = u => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '{}');
const sesion = u => sql('SELECT datos FROM entrenos WHERE usuario_id = ?', [u.id]).map(f => JSON.parse(f.datos));
const S = (kg, r, ok = true, extra = {}) => Object.assign({ kg, r, ok }, extra);
const tarjeta = p => p.locator('#exList .ex').first();
const campo = (p, n, c) => tarjeta(p).locator(`input[aria-label$="${c}"]`).nth(n);
const serie = async (p, n, kg, reps) => { await campo(p, n, 'kilos').fill(kg); await campo(p, n, 'repeticiones').fill(reps); await tarjeta(p).locator('.tick').nth(n).click(); };
const enviado = async p => { await espera(1000); await p.waitForFunction(() => /Guardado en tu cuenta|por revisar/.test(document.querySelector('#saveState').textContent), null, { timeout: 10000 }); };
const caja = p => p.locator('#conflictos');
const sinRed = async (x, fn) => { await x.ctx.setOffline(true); await fn(); await espera(800); await x.ctx.setOffline(false); };
/** Dos navegadores de la misma cuenta, abiertos antes de que ninguno escriba. */
async function dos() { const u = L.nuevoUsuario(); const a = await abrir(u), b = await abrir(u); return { u, a, b }; }
const cerrar = async (...d) => { for (const x of d) { sinErrores(x); await x.ctx.close(); } };

test('M1 la misma serie con valores distintos es un conflicto y la cuenta no se pisa', async () => {
  const { u, c } = await logueado(); await c.api({ semana: 1, gen: 0, sets: { '1|0|0': S('60', '9') } });
  const r = await c.api({ semana: 1, gen: 0, sets: { '1|0|0': S('62', '8') }, base: { '1|0|0': null } });
  assert(r.status === 200 && r.json.conflictos && r.json.conflictos['1|0|0'].kg === '60', JSON.stringify(r.json));
  assert(semana(u)['1|0|0'].kg === '60', 'se pisó: ' + semana(u)['1|0|0'].kg);
});
test('M2 cambios en campos distintos de la misma serie se combinan sin preguntar', async () => {
  const { u, c } = await logueado(); const base = S('60', '', false);
  await c.api({ semana: 1, gen: 0, sets: { '1|0|0': base } });
  await c.api({ semana: 1, gen: 0, sets: { '1|0|0': S('60', '9', false) }, base: { '1|0|0': base } });
  const r = await c.api({ semana: 1, gen: 0, sets: { '1|0|0': S('60', '', true, { rir: '2' }) }, base: { '1|0|0': base } });
  const v = semana(u)['1|0|0'];
  assert(!Object.keys(r.json.conflictos || {}).length && v.r === '9' && v.ok === true && v.rir === '2', JSON.stringify([r.json, v]));
});
test('M3 el mismo cambio dos veces no es conflicto, y un cliente anterior (sin base) sigue funcionando', async () => {
  const { u, c } = await logueado();
  await c.api({ semana: 1, gen: 0, sets: { '1|0|0': S('60', '9') } });
  const r = await c.api({ semana: 1, gen: 0, sets: { '1|0|0': S('60', '9') }, base: { '1|0|0': null } });
  assert(!Object.keys(r.json.conflictos || {}).length, JSON.stringify(r.json));
  await c.api({ semana: 1, gen: 0, sets: { '1|0|0': S('65', '5') } }); assert(semana(u)['1|0|0'].kg === '65');
});
test('M4 notas y mediciones del mismo día también avisan en vez de pisarse', async () => {
  const { u, c } = await logueado(); L.consentir(u);
  await c.api({ semana: 0, gen: 0, plan: { over_set: { 'nota|1|1': { t: 'desde el móvil' } }, body_set: [{ d: '2026-03-01', kg: 80 }] } });
  const r = await c.api({ semana: 0, gen: 0, plan: { over_set: { 'nota|1|1': { t: 'desde el portátil' }, 'ajuste|x': 1 }, base_over: { 'nota|1|1': null }, body_set: [{ d: '2026-03-01', kg: 81 }], base_body: { '2026-03-01': null } } });
  assert(r.json.conflictos_plan && r.json.conflictos_plan['nota|1|1'].t === 'desde el móvil' && r.json.conflictos_body['2026-03-01'].kg === 80, JSON.stringify(r.json));
  assert(plan(u).over['nota|1|1'].t === 'desde el móvil' && JSON.parse(sql('SELECT datos FROM mediciones WHERE usuario_id = ?', [u.id])[0].datos).kg === 80 && plan(u).over['ajuste|x'] === 1, JSON.stringify(plan(u)));
});
test('M5 en la app el conflicto se muestra y se elige la versión de este dispositivo', async () => {
  const { u, a, b } = await dos();
  await serie(a.p, 0, '60', '9'); await enviado(a.p);
  await sinRed(b, () => serie(b.p, 0, '62', '8')); await caja(b.p).locator('.panel').waitFor();
  const t = await caja(b.p).textContent(); assert(/60 kg × 9/.test(t) && /62 kg × 8/.test(t), t);
  assert(semana(u)['1|0|0'].kg === '60' && await campo(b.p, 0, 'kilos').inputValue() === '60', 'la cuenta o la pantalla no muestran la de la cuenta');
  assert(await campo(b.p, 0, 'kilos').isDisabled() && await tarjeta(b.p).locator('.tick').nth(0).isDisabled(), 'la serie en conflicto sigue editable');
  assert(await campo(b.p, 1, 'kilos').isEnabled(), 'bloqueó de más');
  await caja(b.p).getByRole('button', { name: 'Usar la de este dispositivo' }).click(); await enviado(b.p);
  assert(semana(u)['1|0|0'].kg === '62' && !(await caja(b.p).isVisible()), JSON.stringify(semana(u)));
  const h = sesion(u); assert(h.length === 1 && h[0].s[0][0] === 62, 'historial: ' + JSON.stringify(h)); await cerrar(a, b);
});
test('M6 series distintas de la misma sesión en dos dispositivos quedan las dos, también en el historial', async () => {
  const { u, a, b } = await dos();
  await serie(a.p, 0, '60', '9'); await enviado(a.p);
  await serie(b.p, 1, '60', '8'); await enviado(b.p);
  assert(semana(u)['1|0|0'].ok && semana(u)['1|0|1'].ok, JSON.stringify(semana(u)));
  const h = sesion(u); assert(h.length === 1 && h[0].s.length === 2, 'historial: ' + JSON.stringify(h));
  assert(await campo(b.p, 0, 'kilos').inputValue() === '60' && !(await caja(b.p).isVisible()), 'no muestra la serie del otro dispositivo'); await cerrar(a, b);
});
test('M7 el conflicto sobrevive a recargar, avisa al salir y se puede dejar la de la cuenta', async () => {
  const { u, a, b } = await dos();
  await serie(a.p, 0, '60', '9'); await enviado(a.p);
  await sinRed(b, () => serie(b.p, 0, '62', '8')); await caja(b.p).locator('.panel').waitFor();
  await b.p.reload(); await enviado(b.p); await caja(b.p).locator('.panel').waitFor();
  let aviso = ''; b.p.once('dialog', d => { aviso = d.message(); d.dismiss(); });
  await b.p.locator('a[href^="salir.php"]').first().evaluate(e => e.click()); await espera(500);
  assert(/sin sincronizar|sin resolver/i.test(aviso), 'no avisó: ' + aviso);
  await caja(b.p).getByRole('button', { name: 'Dejar la de la cuenta' }).click(); await espera(500);
  assert(semana(u)['1|0|0'].kg === '60' && !(await caja(b.p).isVisible()));
  await b.p.reload(); await listo(b.p); assert(!(await caja(b.p).isVisible()), 'volvió a aparecer'); await cerrar(a, b);
});
test('M8 en la app una nota distinta también se pregunta, y nada del texto se pierde', async () => {
  const { u, a, b } = await dos();
  await a.p.fill('#sessNote', 'nota del primero'); await enviado(a.p);
  await sinRed(b, () => b.p.fill('#sessNote', 'nota del segundo')); await caja(b.p).locator('.panel').waitFor();
  const t = await caja(b.p).textContent(); assert(t.includes('nota del primero') && t.includes('nota del segundo'), t);
  assert(plan(u).over['nota|1|1'].t === 'nota del primero' && await b.p.locator('#sessNote').inputValue() === 'nota del primero');
  await caja(b.p).getByRole('button', { name: 'Usar la de este dispositivo' }).click(); await enviado(b.p);
  assert(plan(u).over['nota|1|1'].t === 'nota del segundo' && !(await caja(b.p).isVisible()), JSON.stringify(plan(u).over)); await cerrar(a, b);
});
test('M9 un valor imposible no se convierte en otro al guardarlo ni vuelve cambiado a la pantalla', async () => {
  const { u, a, b } = await dos(); await b.ctx.close();
  await serie(a.p, 0, '-5', '10'); await enviado(a.p);
  assert(semana(u)['1|0|0'].kg === '' && await campo(a.p, 0, 'kilos').inputValue() === '-5', JSON.stringify(semana(u)));
  await serie(a.p, 1, '60kg', '8'); await enviado(a.p);
  assert(await campo(a.p, 1, 'kilos').inputValue() === '60kg', 'la pantalla cambió lo escrito'); await a.ctx.close();
});
