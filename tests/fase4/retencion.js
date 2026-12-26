// Bloque 4C: constancia, logros, metas, récords y recordatorios, sin premiar el exceso.
const L = require('./comun'); const { test, assert, sql, espera, sinErrores, listo, abrir, B, ROOT, fs, entrada, clave, E1 } = L;
const MOTOR = require(ROOT + '/tools/motor.js')(JSON.parse(fs.readFileSync(ROOT + '/tools/ejercicios.json', 'utf8')));
const mas = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const LUNES = '2026-03-02';
/** Historial con `dias[i]` días entrenados en la semana i (a partir del lunes 2 de marzo). */
function historial(dias, extra = {}) {
  const h = {}; dias.forEach((n, i) => { for (let d = 0; d < n; d++) { const f = mas(LUNES, i * 7 + d); h['k' + i + d] = Object.assign({ ej: E1, n: 'Press inclinado con barra a 30°', f, w: 2, b: 1, d: 1, s: [[60, 8, 2]] }, extra); } });
  return h;
}
const hace = n => mas(new Date().toISOString().slice(0, 10), -n);
const guardar = (u, f, s) => sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(f), JSON.stringify(entrada(f, { s })), '2026-01-01 00:00:00']);
async function movil(u = L.nuevoUsuario(), ancla = '') {
  const x = await abrir(Object.assign(u, { vistas: true })); await x.p.setViewportSize({ width: 390, height: 800 });
  await x.p.goto(B + 'app.php' + ancla); await listo(x.p); await espera(400); return Object.assign(x, { u });
}
const overCuenta = u => { const f = sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]; return f ? JSON.parse(f.datos).over || {} : {}; };

test('G1 la racha cuenta semanas cumplidas; una semana de descanso o incompleta no la rompe, dos vacías sí', async () => {
  const r = (dias, hoyOffset) => MOTOR.racha(historial(dias), { hoy: mas(LUNES, (dias.length - 1) * 7 + (hoyOffset || 0)), meta: 3 });
  assert(r([3, 3, 1, 0, 3, 1], 1).actual === 3, 'descanso: ' + JSON.stringify(r([3, 3, 1, 0, 3, 1], 1)));
  assert(r([3, 3, 0, 0, 3, 3], 3).actual === 2 && r([3, 3, 0, 0, 3, 3], 3).mejor === 2, 'dos vacías');
  assert(r([3, 3, 0, 0], 0).actual === 2, 'la semana en curso todavía no cuenta como vacía');
  assert(r([3, 0, 0, 0], 0).actual === 0 && r([3, 0, 0, 0], 0).mejor === 1, 'corte');
  assert(r([3, 6, 7], 6).actual === 3, 'entrenar de más no suma más: ' + r([3, 6, 7], 6).actual);
  assert(MOTOR.metaDias(9) === 6 && MOTOR.metaDias(0, 4) === 4 && MOTOR.metaDias('x') === 3, 'meta fuera de rango');
});
test('G2 logros personales: constancia, récords y descargas; ninguno premia más volumen o entrenar sin descanso', async () => {
  const h = historial([3, 3, 3, 3]); h.k00.s = [[60, 8, 2]]; h.k30.s = [[70, 8, 2]]; h.k31.dl = 1;
  const l = MOTOR.logros(h, { hoy: mas(LUNES, 27), meta: 3 }), por = id => l.find(x => x.id === id);
  assert(por('s1').hecho && por('s10').hecho && !por('s25').hecho && JSON.stringify(por('s25').avance) === '[12,25]', JSON.stringify(l));
  assert(por('r4').hecho && !por('r8').hecho && por('pr1').hecho && por('desc').hecho, JSON.stringify(l));
  assert(!l.some(x => /kilos movidos|series en|d[ií]as seguidos/i.test(x.titulo + x.texto)), 'premia exceso');
  assert(MOTOR.logros({}, { hoy: LUNES, meta: 3 }).every(x => !x.hecho), 'logros sin datos');
});
test('G3 récord nuevo: solo si supera algo anterior, nunca en la primera sesión', async () => {
  const previas = Object.values(historial([2]));
  assert(MOTOR.nuevoRecord(previas, E1, 'Press inclinado con barra a 30°', 65, 8), 'más peso');
  assert(MOTOR.nuevoRecord(previas, E1, 'Press inclinado con barra a 30°', 60, 10), 'más repeticiones');
  assert(!MOTOR.nuevoRecord(previas, E1, 'Press inclinado con barra a 30°', 60, 8) && !MOTOR.nuevoRecord(previas, E1, 'Press inclinado con barra a 30°', 55, 8), 'no es récord');
  assert(!MOTOR.nuevoRecord([], E1, 'Press inclinado con barra a 30°', 100, 8), 'primera vez');
});
test('G4 el recordatorio se exporta como calendario semanal, sin servicios externos', async () => {
  const ics = MOTOR.calendarioIcs({ dias: [1, 3, 5], hora: '18:30', hoy: '2026-03-04' });
  for (const t of ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR', 'DTSTART:20260304T183000', 'BEGIN:VALARM', 'END:VCALENDAR']) assert(ics.includes(t + '\r\n') || ics.endsWith(t + '\r\n'), 'falta ' + t + '\n' + ics);
  assert(MOTOR.calendarioIcs({ dias: [], hora: '18:30', hoy: '2026-03-04' }) === '' && MOTOR.calendarioIcs({ dias: [1], hora: 'mal', hoy: '2026-03-04' }) === '', 'datos inválidos');
});
test('G5 «Hoy» muestra la semana y la racha; la meta semanal se elige, se guarda en la cuenta y persiste', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(0), [[60, 8, 2]]); guardar(u, hace(7), [[60, 8, 2]]);
  const x = await movil(u, '#metas'); const m = x.p.locator('#metas');
  await m.getByLabel('Entrenamientos por semana').selectOption('2'); await espera(1600);
  assert(overCuenta(u).meta && overCuenta(u).meta.d === 2, JSON.stringify(overCuenta(u)));
  await x.p.reload(); await listo(x.p); await espera(400); assert(await m.getByLabel('Entrenamientos por semana').inputValue() === '2', 'no persistió');
  await x.p.evaluate(() => { location.hash = 'hoy'; }); await espera(300);
  const s = await x.p.locator('#hoy .semana').textContent(); assert(/1 de 2/.test(s) && /racha/i.test(s), s);
  sinErrores(x); await x.ctx.close();
});
test('G6 meta de peso en un ejercicio: avance visible y se puede quitar', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(7), [[60, 8, 2]]);
  const x = await movil(u, '#metas'); const m = x.p.locator('#metas');
  await m.getByLabel('Ejercicio de la meta').selectOption(E1); await m.getByLabel('Peso objetivo (kg)').fill('80'); await m.getByRole('button', { name: 'Añadir meta' }).click();
  const item = m.locator('.meta-item'); assert(await item.count() === 1 && /60 de 80 kg/.test(await item.textContent()), await m.textContent());
  assert(await item.getByRole('progressbar').getAttribute('aria-valuenow') === '75', 'avance'); await espera(1600);
  assert(overCuenta(u)['metaf|' + E1].kg === 80, JSON.stringify(overCuenta(u)));
  await item.getByRole('button', { name: /Quitar/ }).click(); await espera(1600); assert(await item.count() === 0 && !overCuenta(u)['metaf|' + E1], 'no se quitó'); sinErrores(x); await x.ctx.close();
});
test('G7 al batir un récord aparece un aviso discreto, una sola vez y sin tapar el entrenamiento', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(7), [[60, 8, 2]]);
  const x = await movil(u); await x.p.locator('#hoy').getByRole('button', { name: /entrenamiento/ }).click(); await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click();
  const card = x.p.locator('#exList .ex.enf-actual'), kilos = card.locator('input[aria-label$="kilos"]'), reps = card.locator('input[aria-label$="repeticiones"]');
  await kilos.nth(0).fill('65'); await reps.nth(0).fill('8'); await x.p.getByRole('button', { name: 'Serie hecha' }).click();
  const aviso = x.p.locator('#recordAviso'); await aviso.waitFor(); assert(/récord/i.test(await aviso.textContent()) && /65 kg/.test(await aviso.textContent()), await aviso.textContent());
  assert(await aviso.getAttribute('role') === 'status', 'no se anuncia');
  const a = await aviso.boundingBox(), r = await x.p.locator('#enfRapido').boundingBox(); assert(a.y + a.height <= r.y + 1, 'tapa los botones');
  await aviso.getByRole('button', { name: 'Cerrar aviso' }).click(); await kilos.nth(1).fill('65'); await reps.nth(1).fill('8'); await x.p.getByRole('button', { name: 'Serie hecha' }).click(); await espera(400);
  assert(!(await aviso.isVisible()), 'repitió el aviso'); sinErrores(x); await x.ctx.close();
});
test('G8 recordatorios: apagados de partida; al activarlos avisa en «Hoy» ese día y descarga el calendario', async () => {
  const x = await movil(L.nuevoUsuario(), '#metas'); const m = x.p.locator('#metas');
  assert(await m.locator('.aviso-dias input:checked').count() === 0, 'venían activados');
  const hoyIso = await x.p.evaluate(() => (new Date().getDay() + 6) % 7);
  await m.locator('.aviso-dias input').nth(hoyIso).check(); await m.getByLabel('Hora').fill('18:00'); await espera(200);
  const [descarga] = await Promise.all([x.p.waitForEvent('download'), m.getByRole('button', { name: 'Añadir a mi calendario' }).click()]);
  const ics = fs.readFileSync(await descarga.path(), 'utf8'); assert(/RRULE:FREQ=WEEKLY;BYDAY=/.test(ics) && descarga.suggestedFilename().endsWith('.ics'), ics);
  await x.p.evaluate(() => { location.hash = 'hoy'; }); await espera(300);
  assert(/te propusiste entrenar/i.test(await x.p.locator('#hoy').textContent()), 'sin recordatorio en Hoy'); await espera(1500);
  assert(overCuenta(x.u).aviso && overCuenta(x.u).aviso.h === '18:00', JSON.stringify(overCuenta(x.u))); sinErrores(x); await x.ctx.close();
});
test('G9 muchos días seguidos: se sugiere descansar en vez de celebrar', async () => {
  const u = L.nuevoUsuario(); for (let i = 1; i <= 6; i++) guardar(u, hace(i), [[60, 8, 2]]);
  const x = await movil(u); assert(/descans/i.test(await x.p.locator('#hoy .semana').textContent()), await x.p.locator('#hoy .semana').textContent()); sinErrores(x); await x.ctx.close();
});
test('G10 las metas y el recordatorio sobreviven a cambiar de rutina', async () => {
  const x = await movil(); await x.p.evaluate(() => { location.hash = 'metas'; }); await espera(300);
  await x.p.locator('#metas').getByLabel('Entrenamientos por semana').selectOption('5'); await espera(1500);
  await x.p.evaluate(() => { location.hash = 'perfil'; }); await espera(300);
  for (let i = 0; i < 20 && !(await x.p.locator('#qGo').count()); i++) {
    if (await x.p.locator('#quiz .opt[aria-pressed="true"]').count() === 0) await x.p.locator('#quiz .opt').first().click();
    await x.p.locator('#quiz .qnav .btn.gold').click(); await espera(150);
  }
  await x.p.locator('#qGo').click(); await espera(2500); assert(await x.p.locator('.mine').count() === 1, 'no se adoptó la rutina');
  assert(overCuenta(x.u).meta && overCuenta(x.u).meta.d === 5, 'se perdió la meta: ' + JSON.stringify(overCuenta(x.u))); sinErrores(x); await x.ctx.close();
});
test('G11 «Metas y logros» pasa axe en los dos temas y no desborda a 320 px', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(1), [[60, 8, 2]]); const x = await movil(u, '#metas'); await x.p.setViewportSize({ width: 320, height: 720 });
  await x.p.locator('#metas').getByLabel('Ejercicio de la meta').selectOption(E1); await x.p.locator('#metas').getByLabel('Peso objetivo (kg)').fill('80'); await x.p.locator('#metas').getByRole('button', { name: 'Añadir meta' }).click();
  await x.p.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')); const mal = [];
  for (const h of ['metas', 'hoy']) for (const t of ['dark', 'light']) {
    await x.p.evaluate(([h, t]) => { location.hash = h; document.documentElement.dataset.theme = t; }, [h, t]); await espera(400);
    mal.push(...await x.p.evaluate(async () => (await axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa'] })).violations.flatMap(v => v.nodes.slice(0, 2).map(n => v.id + ' ' + n.target.join(' ')))));
    if (await x.p.evaluate(() => document.documentElement.scrollWidth) > 320) mal.push(h + ' desborda');
  }
  assert(!mal.length, mal.join(' | ')); sinErrores(x); await x.ctx.close();
});
