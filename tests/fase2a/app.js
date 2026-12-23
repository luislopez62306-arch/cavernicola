// A. La app en el navegador: registro, sugerencias con decisión, seguridad, historial, equipo y sincronización.
const L = require('../fase1b/lib'); const { test, assert, sql, consentir, espera, ROOT } = L;
const EJ = 'press-banca-inclinado';   // primer ejercicio del día 1: en la semana 1 son 3 series de 8–10 con RIR 3–4
const hace = n => { const d = new Date(Date.now() - n * 86400000), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const entrada = (f, kg, reps, rir = 4, extra = {}) => Object.assign({ ej: EJ, n: 'Press inclinado con barra a 30°', m: 'Pecho superior', f, w: 1, b: 1, d: 2, obj: '8–10', np: 3, dl: 0, c: 0, s: [[kg, reps, rir], [kg, reps, rir], [kg, reps, rir]] }, extra);
const hist = u => sql('SELECT clave, datos FROM entrenos WHERE usuario_id = ? ORDER BY clave', [u.id]).map(f => JSON.parse(f.datos));
const over = u => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '{}').over || {};
const permitir = u => sql("INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, 'recuperacion', '1', 1, ?)", [u.id, L.fecha()]);
async function cuenta(seed, antes) {
  const u = L.nuevoUsuario(); if (antes) antes(u);
  if (seed) { const c = new L.Cliente(); await c.entrar(u.email, u.pw); await c.api({ hist: Object.fromEntries(seed.map(e => [`${e.ej}|${e.f}|${e.d}`, e])) }); }
  const a = await L.abrir(u); return Object.assign(a, { u });
}
const tarjeta = (p, n = 0) => p.locator('#exList .ex').nth(n);
const enviado = async p => { await espera(900); await L.listo(p); };
const serie = async (p, n, kg, reps, rir) => { const c = tarjeta(p); await c.locator('input[aria-label$="kilos"]').nth(n).fill(kg); await c.locator('input[aria-label$="repeticiones"]').nth(n).fill(reps); if (rir !== undefined) await c.locator('input[aria-label$="RIR"]').nth(n).fill(rir); await c.locator('.tick').nth(n).click(); };
const kilos = p => tarjeta(p).locator('input[aria-label$="kilos"]').first();
const sinErrores = a => assert(!a.errores.length, a.errores.join(' · '));

test('A1 marcar series guarda RIR, fecha y ejercicio, y arma el historial; desmarcar lo corrige', async () => {
  const a = await cuenta(); const p = a.p;
  await serie(p, 0, '60', '10', '3'); await serie(p, 1, '60', '9'); await enviado(p);
  const w = JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 1', [a.u.id])[0].datos)['1|0|0'];
  assert(w.rir === '3' && w.f === hace(0) && w.ej === EJ, JSON.stringify(w));
  let h = hist(a.u); assert(h.length === 1 && h[0].ej === EJ && h[0].f === hace(0), JSON.stringify(h));
  assert(JSON.stringify(h[0].s) === '[[60,10,3],[60,9,null]]', JSON.stringify(h[0].s));
  await tarjeta(p).locator('.tick').nth(1).click(); await enviado(p); assert(hist(a.u)[0].s.length === 1, 'no corrigió al desmarcar');
  await tarjeta(p).locator('.tick').nth(0).click(); await enviado(p); assert(hist(a.u).length === 0, 'quedó un registro vacío'); sinErrores(a); await a.ctx.close();
});
test('A2 la sugerencia explica, no rellena nada y solo muestra la subida cuando se acepta', async () => {
  const a = await cuenta([entrada(hace(4), 60, 10)]); const p = a.p, s = tarjeta(p).locator('.sug');
  const texto = await s.textContent(); assert(/62,5/.test(texto) && /sub/i.test(texto), texto);
  await s.locator('summary').click(); assert(/Última vez/.test(await s.textContent()));
  assert(!/62/.test(await kilos(p).getAttribute('placeholder')) && !(await kilos(p).inputValue()), 'subió sin confirmación');
  await s.getByRole('button', { name: 'Aceptar 62,5 kg' }).click();
  assert(/62,5/.test(await kilos(p).getAttribute('placeholder')) && !(await kilos(p).inputValue()), 'aceptar no debe escribir en el campo');
  await enviado(p); await p.reload(); await L.listo(p);
  assert(/62,5/.test(await kilos(p).getAttribute('placeholder')), 'la decisión no se conservó'); sinErrores(a); await a.ctx.close();
});
test('A3 se puede rechazar o cambiar la sugerencia, y una sesión nueva la recalcula', async () => {
  const a = await cuenta([entrada(hace(4), 60, 10)]); const p = a.p, s = () => tarjeta(p).locator('.sug');
  await s().getByRole('button', { name: 'Rechazar' }).click(); assert(/rechazad/i.test(await s().textContent()) && !/62/.test(await kilos(p).getAttribute('placeholder')));
  await s().getByRole('button', { name: 'Cambiar' }).click(); await s().locator('input').fill('61'); await s().getByRole('button', { name: 'Guardar' }).click();
  assert(/61/.test(await kilos(p).getAttribute('placeholder')), await kilos(p).getAttribute('placeholder'));
  await s().getByRole('button', { name: 'Cambiar' }).click(); await s().locator('input').fill('9999'); await s().getByRole('button', { name: 'Guardar' }).click();
  assert(!/9999/.test(await kilos(p).getAttribute('placeholder')), 'aceptó un peso imposible'); sinErrores(a); await a.ctx.close();
});
test('A4 el historial sobrevive a "volver al plan original" y a empezar otro bloque', async () => {
  const a = await cuenta([], null); const p = a.p;
  await serie(p, 0, '60', '10', '4'); await enviado(p);
  await p.getByRole('button', { name: /^S6|Semana 6/ }).first().click(); const b = p.getByRole('button', { name: 'Empezar el bloque 2' }); await b.click(); await p.getByRole('button', { name: 'Pulsa otra vez para confirmar' }).click(); await enviado(p);
  assert(!sql('SELECT 1 AS n FROM progreso WHERE usuario_id = ? AND semana = 1', [a.u.id]).length, 'el registro no se vació');
  assert(hist(a.u).length === 1, 'se perdió el historial'); await p.reload(); await L.listo(p);
  assert(/60/.test(await tarjeta(p).locator('.sug').textContent()), 'la sugerencia no usa el historial'); sinErrores(a); await a.ctx.close();
});
test('A5 cambiar un ejercicio no mezcla sus registros con los del otro', async () => {
  const a = await cuenta(); const p = a.p;
  await serie(p, 0, '60', '10'); await enviado(p);
  await tarjeta(p).getByRole('button', { name: 'Cambiar por la alternativa' }).click();
  assert(!(await kilos(p).inputValue()) && (await tarjeta(p).locator('.tick').first().getAttribute('aria-pressed')) === 'false', 'muestra datos del otro ejercicio');
  await serie(p, 0, '40', '10'); await enviado(p);
  const h = hist(a.u); assert(h.length === 2 && h.find(x => x.ej === EJ).s[0][0] === 60 && h.find(x => x.ej === 'press-inclinado-smith').s[0][0] === 40, JSON.stringify(h)); sinErrores(a); await a.ctx.close();
});
test('A6 marcar molestia quita la carga y avisa; sin autorización no se guarda', async () => {
  const sin = await cuenta([entrada(hace(4), 60, 10)]); let p = sin.p;
  await tarjeta(p).getByRole('button', { name: 'Me molesta este ejercicio' }).click();
  const t = await tarjeta(p).textContent(); assert(/no lo hagas/i.test(t) && /profesional/i.test(t) && /no se guarda/i.test(t), t.slice(0, 300));
  assert(!(await tarjeta(p).locator('.sug').getByRole('button', { name: /Aceptar/ }).count()), 'ofrece una carga');
  await enviado(p); assert(!Object.keys(over(sin.u)).some(k => k.startsWith('dolor')), 'se guardó sin permiso'); sinErrores(sin); await sin.ctx.close();
  const con = await cuenta(null, permitir); p = con.p;
  await tarjeta(p).getByRole('button', { name: 'Me molesta este ejercicio' }).click(); await enviado(p);
  assert(over(con.u)['dolor|' + EJ], 'no se guardó con permiso');
  await p.reload(); await L.listo(p); await tarjeta(p).getByRole('button', { name: 'Ya no me molesta' }).click(); await enviado(p); assert(!over(con.u)['dolor|' + EJ]); sinErrores(con); await con.ctx.close();
});
test('A7 sueño, agujetas y cansancio solo se piden con autorización y no cambian cargas solos', async () => {
  const sin = await cuenta(); let p = sin.p; const d = () => p.locator('details.rec');
  await d().locator('summary').click(); assert(await d().getByRole('link', { name: /Autorizar/ }).count() === 1 && !(await d().getByRole('button').count())); await sin.ctx.close();
  const con = await cuenta([entrada(hace(4), 60, 10)], permitir); p = con.p;
  await d().locator('summary').click(); for (const n of ['Dormí mal', 'Muchas', 'Alto']) { await d().getByRole('button', { name: n, exact: true }).click(); if (!(await d().getAttribute('open') !== null)) await d().locator('summary').click(); }
  await enviado(p); const r = over(con.u)['rec|' + hace(0)]; assert(r && r.s === 'mal' && r.g === 'mucho' && r.c === 'alto', JSON.stringify(r));
  const s = await tarjeta(p).locator('.sug').textContent(); assert(!/62,5/.test(s) && /cansancio/i.test(s), 'sugiere subir con mala recuperación: ' + s);
  assert(/no es una medición/i.test(await p.locator('#motorPanel').textContent())); sinErrores(con); await con.ctx.close();
});
test('A8 con equipo limitado propone otro ejercicio y sus series quedan a su nombre', async () => {
  const a = await cuenta(); const p = a.p; await p.locator('#mtPrefs summary').click();
  for (const n of ['Barra', 'Máquinas', 'Poleas', 'Multipower (Smith)']) await p.locator('#mtPrefs').getByLabel(n, { exact: true }).uncheck();
  await p.locator('#mtPrefs').getByRole('button', { name: 'Guardar ajustes' }).click();
  await tarjeta(p).getByRole('button', { name: /^Usar Press inclinado con mancuernas/ }).click();
  assert(/mancuernas/.test(await tarjeta(p).locator('.ex-name').textContent()));
  await serie(p, 0, '22', '10'); await enviado(p); assert(hist(a.u)[0].ej === 'press-inclinado-mancuernas', JSON.stringify(hist(a.u)));
  await p.reload(); await L.listo(p); assert(/mancuernas/.test(await tarjeta(p).locator('.ex-name').textContent()), 'no se conservó'); sinErrores(a); await a.ctx.close();
});
test('A9 la descarga se sugiere con varias señales y solo se aplica si se acepta', async () => {
  const seed = [];
  for (const ej of ['remo-barra', 'curl-barra']) { seed.push(entrada(hace(6), 100, 10, 2, { ej }), entrada(hace(2), 90, 8, 1, { ej })); }
  const marcar = u => { permitir(u); sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 0, ?, ?)', [u.id, JSON.stringify({ over: { ['rec|' + hace(1)]: { s: 'mal', g: 'mucho', c: 'alto' }, ['rec|' + hace(2)]: { s: 'mal', g: 'mucho', c: 'alto' } } }), L.fecha()]); };
  const a = await cuenta(seed, marcar); const p = a.p, d = p.locator('#mtDescarga');
  assert(/descarga/i.test(await d.textContent()) && /S1|Semana 1/.test(await p.locator('#sessHead .eyebrow').textContent()), 'se aplicó sola');
  // Desde la fase 6B una cuenta nueva no lleva descarga por calendario: la semana actual pasa a ser de descarga, y se puede deshacer
  const series = () => p.locator('#exList .tick').count(), antes = await series();
  await d.getByRole('button', { name: 'Hacer esta semana de descarga' }).click(); assert(/Descarga/.test(await p.locator('#phase').textContent()) && await series() < antes, 'no se aplicó');
  await p.locator('#plan').getByRole('button', { name: /semana normal/i }).click(); assert(await series() === antes, 'no se deshizo'); await p.locator('#mtDescarga').getByRole('button', { name: 'Ahora no' }).click();
  assert(!(await p.locator('#mtDescarga button').count()), 'sigue insistiendo'); sinErrores(a); await a.ctx.close();
});
test('A10 historial por ejercicio: récords, estimación con sus límites, estancamiento y borrar un registro', async () => {
  const a = await cuenta([21, 17, 13, 9, 5].map(n => entrada(hace(n), 60, 8, 1))); const p = a.p, m = p.locator('#motorPanel');
  const t = await m.textContent(); assert(/sin superar/i.test(t) && /estimaci|aproximaci/i.test(t) && /constancia/i.test(t), t.slice(0, 400));
  await m.locator('#mtEj').selectOption(EJ); const filas = m.locator('#mtSesiones li'); assert(await filas.count() === 5);
  await filas.first().getByRole('button', { name: /Quitar/ }).click(); await filas.first().getByRole('button', { name: /confirmar/i }).click();
  await enviado(p); assert(hist(a.u).length === 4, 'no se borró en la cuenta'); sinErrores(a); await a.ctx.close();
});
test('A11 sin conexión el historial queda pendiente y llega después, incluso si hubo un reinicio en otro dispositivo', async () => {
  const a = await cuenta(); const p = a.p;
  await p.route('**/api/progreso.php', r => r.request().method() === 'POST' ? r.abort() : r.continue());
  await serie(p, 0, '60', '10'); await espera(900); assert(!hist(a.u).length);
  const c = new L.Cliente(); await c.entrar(a.u.email, a.u.pw); await c.api({ reset: true, gen: 0, rid: 'otrodispositivo1', semanas: {}, plan: { custom: null } });
  await p.unroute('**/api/progreso.php'); await p.reload(); await espera(3000);
  assert(hist(a.u).length === 1, 'se perdió la sesión hecha sin conexión'); await a.ctx.close();
});
test('A12 en móvil el panel y la sugerencia caben sin desplazamiento lateral y sin fallos de accesibilidad', async () => {
  const a = await cuenta([21, 17, 13, 9, 5].map(n => entrada(hace(n), 60, 8, 1)), permitir); const p = a.p;
  await p.setViewportSize({ width: 390, height: 800 }); await espera(400);
  assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'hay desplazamiento lateral');
  await p.addScriptTag({ path: require.resolve('axe-core/axe.min.js') }).catch(async () => { await p.evaluate(require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')); });
  const mal = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id + ' ' + v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')));
  assert(!mal.length, mal.join(' · ')); await a.ctx.close();
});
test('A13 el registro anterior a la 2A (sin ejercicio ni fecha) se sigue viendo y pasa al historial al cambiar de rutina', async () => {
  const a = await cuenta(null, u => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 1, ?, ?)', [u.id, JSON.stringify({ '1|0|0': { kg: '55', r: '10', ok: true } }), L.fecha()])); const p = a.p;
  assert(await kilos(p).inputValue() === '55' && (await tarjeta(p).locator('.tick').first().getAttribute('aria-pressed')) === 'true', 'no se ve el dato antiguo');
  assert((await p.locator('#mtSesiones li').allTextContents()).join().includes('55 kg'), 'no aparece en el historial');
  await p.getByRole('button', { name: /^S6|Semana 6/ }).first().click(); await p.getByRole('button', { name: 'Empezar el bloque 2' }).click(); await p.getByRole('button', { name: 'Pulsa otra vez para confirmar' }).click(); await enviado(p);
  const h = hist(a.u); assert(h.length === 1 && h[0].ej === EJ && h[0].f === null && h[0].s[0][0] === 55, JSON.stringify(h)); sinErrores(a); await a.ctx.close();
});
test('A14 cargas y repeticiones imposibles no entran en el historial ni en las sugerencias', async () => {
  const a = await cuenta(); const p = a.p;
  await serie(p, 0, 'abc', '10'); await serie(p, 1, '-5', '10'); await serie(p, 2, '9999', '10'); await enviado(p);
  assert(!hist(a.u).length, JSON.stringify(hist(a.u)));
  assert(!/NaN|9999|undefined|Infinity/.test(await p.locator('#progreso').textContent()) && !/NaN|9999|undefined/.test(await tarjeta(p).locator('.sug').textContent()), 'se coló un valor imposible'); sinErrores(a); await a.ctx.close();
});
test('A15 con la misma sesión, a quien empieza se le pide repetirla y a quien tiene experiencia se le propone subir', async () => {
  const datos = [entrada(hace(4), 60, 10)];
  const nivel = n => u => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 0, ?, ?)', [u.id, JSON.stringify({ over: { motor: { nivel: n } } }), L.fecha()]);
  const nuevo = await cuenta(datos, nivel('principiante')); assert((await tarjeta(nuevo.p).locator('.sug').getAttribute('data-accion')) === 'mantener'); await nuevo.ctx.close();
  const exp = await cuenta(datos, nivel('avanzado')); assert((await tarjeta(exp.p).locator('.sug').getAttribute('data-accion')) === 'subir'); await exp.ctx.close();
});
test('A16 la exportación incluye el historial y el informe para el coach no lleva datos personales', async () => {
  const a = await cuenta([entrada(hace(4), 60, 10)]); const p = a.p;
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#btnExport').click()]);
  const j = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')); assert(Object.values(j.hist || {}).some(e => e.ej === EJ), 'sin historial');
  const inf = await p.evaluate(() => JSON.stringify(window.forjaInforme()));
  assert(JSON.parse(inf).version === 1 && !inf.includes(a.u.email) && JSON.parse(inf).recuperacion === null, 'sin autorización no va la recuperación: ' + inf.slice(0, 300)); sinErrores(a); await a.ctx.close();
});
test('A17 el generador de rutinas respeta el equipo marcado', async () => {
  const a = await cuenta(null, u => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 0, ?, ?)', [u.id, JSON.stringify({ over: { motor: { nivel: 'principiante', dias: 3, equipo: ['mancuernas'] } } }), L.fecha()])); const p = a.p;
  await p.locator('#genForm button[type="submit"]').click(); await espera(500);
  const nombres = await p.locator('#genOut td.ex-c b').evaluateAll(n => n.map(x => x.firstChild.textContent));
  const motor = require(ROOT + '/tools/motor.js')(require(ROOT + '/tools/ejercicios.json'));
  const malos = nombres.filter(n => !motor.disponible(n, ['mancuernas']));
  assert(nombres.length > 5, 'no encontré ejercicios: ' + nombres.length); assert(malos.length <= nombres.length * 0.25, 'demasiados sin equipo: ' + malos.join(', ')); sinErrores(a); await a.ctx.close();
});
test('A18 cambiar un ejercicio no le pasa a la alternativa los registros anteriores a la 2A', async () => {
  const a = await cuenta(null, u => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 1, ?, ?)', [u.id, JSON.stringify({ '1|0|0': { kg: '55', r: '10', ok: true } }), L.fecha()])); const p = a.p;
  await tarjeta(p).getByRole('button', { name: 'Cambiar por la alternativa' }).click();
  assert(!(await kilos(p).inputValue()), 'los 55 kg aparecen en la alternativa');
  await enviado(p); assert(!(await p.locator('#mtEj option').allTextContents()).some(t => /Smith/.test(t)), 'el historial los atribuye a la alternativa');
  await p.reload(); await L.listo(p); assert(!(await kilos(p).inputValue()), 'tras recargar aparecen en la alternativa');
  await tarjeta(p).getByRole('button', { name: /Volver al ejercicio|Cambiar por la alternativa/ }).click();
  assert(await kilos(p).inputValue() === '55', 'al volver se perdieron'); sinErrores(a); await a.ctx.close();
});
test('A19 importar un archivo con historial mal formado no rompe la app y solo entra lo válido', async () => {
  const a = await cuenta(); const p = a.p;
  const bueno = entrada(hace(4), 60, 10), malos = { x: null, 'a|b|1': { ej: EJ, s: 'no' }, [`${EJ}|2026-01-01|1`]: { ej: EJ, f: 5, s: [[60, 10, 1]] }, [`${EJ}|2026-01-02|1`]: { ej: EJ, f: '2026-01-02', n: { a: 1 }, b: 1, w: 1, d: 1, s: [[60, 10, 1]] }, [`${EJ}|2026-01-03|1`]: { ej: 7, s: [] } };
  const datos = { app: 'rir', v: 1, prog: {}, over: {}, body: [], custom: null, hist: Object.assign({ [`${EJ}|${bueno.f}|2`]: bueno }, malos) };
  p.on('dialog', d => d.accept());
  await p.locator('#fileImport').setInputFiles({ name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(datos)) }); await enviado(p); await espera(600);
  sinErrores(a); assert(await p.locator('#mtSesiones li').count() === 1, 'filas: ' + await p.locator('#mtSesiones li').count()); assert(hist(a.u).length === 1);
  await p.reload(); await L.listo(p); assert(await p.locator('#exList .ex').count() > 0); sinErrores(a); await a.ctx.close();
});
test('A20 un registro sin nombre se muestra con el del catálogo, no en blanco', async () => {
  const sinNombre = entrada(hace(4), 60, 10); delete sinNombre.n;
  const a = await cuenta([sinNombre]); const p = a.p;
  const op = await p.locator('#mtEj option').allTextContents(); assert(op.length === 1 && op[0].trim().length > 5, JSON.stringify(op));
  assert(/Press/.test(await p.locator('#prList').textContent()), 'récord sin nombre'); sinErrores(a); await a.ctx.close();
});
test('A21 la experiencia y los días guardados preseleccionan el generador también al volver a abrir', async () => {
  const a = await cuenta(null, u => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, 0, ?, ?)', [u.id, JSON.stringify({ over: { motor: { nivel: 'principiante', dias: 3 } } }), L.fecha()])); const p = a.p;
  const marcado = k => p.locator(`#genForm .seg[data-k="${k}"] button[aria-pressed="true"]`).getAttribute('data-v');
  assert(await marcado('nivel') === 'principiante' && await marcado('dias') === '3', (await marcado('nivel')) + ' / ' + (await marcado('dias')));
  await p.locator('#genForm .seg[data-k="dias"] button[data-v="5"]').click(); await p.locator('#genForm button[type="submit"]').click(); await espera(300);
  await p.getByRole('button', { name: /^S2|Semana 2/ }).first().click(); assert(await marcado('dias') === '5', 'pisó lo que acabas de elegir'); sinErrores(a); await a.ctx.close();
});
