// Fase 6B en el navegador: perfil, biblioteca, periodización, adaptación con confirmación e historial.
const L = require('../fase4/comun'), { test, assert, sql, fecha, ROOT, fs, B, espera, listo, abrir, entrada, clave, E1, sinErrores } = L;
const CAT = JSON.parse(fs.readFileSync(ROOT + '/tools/ejercicios.json', 'utf8')), porNombre = Object.fromEntries(CAT.map(x => [x.nombre, x]));
const HT = CAT.find(x => x.patron === 'empuje-cadera' && x.equipo === 'barra').nombre;
const hace = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const plan0 = u => JSON.parse((sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0] || { datos: '{}' }).datos), over = u => plan0(u).over || {};
const guardar = (u, f, extra = {}, d = 1) => { const e = entrada(f, extra); sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(f, d, e.ej), JSON.stringify(e), fecha()]); };
const semilla = (u, w, d) => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, w, JSON.stringify(d), fecha()]);
const hist = u => sql('SELECT datos FROM entrenos WHERE usuario_id = ?', [u.id]).map(f => JSON.parse(f.datos));
async function movil(u = L.nuevoUsuario(), ancla = 'hoy') { const x = await abrir(Object.assign(u, { vistas: true })); await x.p.setViewportSize({ width: 390, height: 844 }); await ir(x.p, ancla); return Object.assign(x, { u }); }
const ir = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await espera(350); };
const tarjeta = (p, n = 0) => p.locator('#exList .ex').nth(n), fin = async x => { sinErrores(x); await x.ctx.close(); };
const serie = async (p, n, kg, reps) => { const c = tarjeta(p); await c.locator('input[aria-label$="kilos"]').nth(n).fill(kg); await c.locator('input[aria-label$="repeticiones"]').nth(n).fill(reps); await c.locator('.tick').nth(n).click(); };
const generar = async (p, abrirMas) => { if (abrirMas && !(await p.locator('.gen-mas').first().evaluate(d => d.open))) await p.locator('.gen-mas summary').first().click(); };

test('W1 el perfil deportivo se guarda en la cuenta sin molestia ni recuperación, el generador lo respeta y se puede borrar', async () => {
  const x = await movil(undefined, 'generador'), p = x.p, f = p.locator('#genForm'); await f.getByRole('group', { name: 'Días por semana' }).getByRole('button', { name: '2' }).click();
  await p.selectOption('#gMin', '45'); await f.getByRole('group', { name: 'Músculos prioritarios' }).getByRole('button', { name: 'Glúteo' }).click(); await f.getByRole('group', { name: 'Músculos prioritarios' }).getByRole('button', { name: 'Hombros' }).click();
  await generar(p, true); await p.fill('#gExc', HT); await p.locator('#gExc').press('Tab'); await p.selectOption('#gSem', '8');
  await f.evaluate(e => e.requestSubmit()); await p.locator('#genOut .gday').first().waitFor(); assert(await p.locator('#genOut .gday').count() === 2, 'días');
  const nombres = await p.locator('#genOut td.ex-c b').evaluateAll(l => l.map(b => b.firstChild.textContent)); assert(nombres.every(n => porNombre[n]) && !nombres.includes(HT), nombres.join());
  assert(/Por qué este reparto/.test(await p.locator('#genOut').textContent()) && await p.locator('#genOut .sem-vista').count(), 'sin explicación o vista semanal'); await espera(1500);
  const o = over(x.u); assert(o.perfil && o.perfil.minutos === 45 && o.perfil.prioridades.length === 2 && o.perfil.excluidos.length === 1 && o.motor.dias === 2 && !/les|recup/.test(Object.keys(o.perfil).join()), JSON.stringify(o)); assert(!plan0(x.u).custom, 'cambió el plan sin confirmar');
  await p.reload(); await listo(p); await ir(p, 'generador'); assert(await p.inputValue('#gMin') === '45', 'no se conservó');
  await p.locator('#genPerfil button').click(); await p.locator('#genPerfil button').click(); await espera(1500); assert(!over(x.u).perfil && !over(x.u).motor, 'no se borró'); await fin(x);
});
test('W2 biblioteca: filtros, ficha completa y adoptar con doble confirmación; el historial no se pierde', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(9), { s: [[60, 8, 2]] }); semilla(u, 1, { '1|0|0': { kg: '60', reps: '8', ok: true, f: hace(9), ej: E1 } }); const x = await movil(u, 'programas'), p = x.p;
  const total = await p.locator('.pg-item').count(); assert(total >= 30, total + ' programas'); const filtro = p.locator('#programas select').first(); await filtro.selectOption({ index: 2 }); await espera(200); const n = await p.locator('.pg-item').count(); assert(n > 0 && n < total, 'filtro: ' + n); await filtro.selectOption({ index: 0 }); assert(!(await p.locator('#progNada').isVisible()), 'dice que no hay programas habiendo');
  await p.locator('.pg-item', { hasText: 'En casa con mancuernas' }).click(); const alt = (await p.locator('#progDetalle .ex-c small').allTextContents()).filter(t => t.startsWith('Alternativa: ')).map(t => t.slice(13)).filter(t => t !== '—'); assert(alt.length > 5 && alt.every(n => ['mancuernas', 'corporal', 'peso'].includes(porNombre[n].equipo)), 'alternativas con otro equipo: ' + alt.join());
  await p.locator('.pg-item').first().click(); const d = p.locator('#progDetalle'), t = await d.textContent();
  for (const s of ['semanas', 'Series directas por músculo', 'Calentamiento', 'Alternativa', 'RIR', 'Descanso', 'Tu semana']) assert(t.includes(s), 'falta ' + s); assert(!plan0(u).custom, 'cambió sin confirmar');
  await p.setViewportSize({ width: 320, height: 800 }); await d.locator('details summary').first().click(); await espera(200);
  const corta = await d.locator('details table').evaluateAll(l => l.filter(t => t.offsetParent && t.getBoundingClientRect().right > t.closest('details').getBoundingClientRect().right).length + '/' + l.length); assert(/^0\/[1-9]/.test(corta), 'tabla cortada a 320 px: ' + corta); await p.setViewportSize({ width: 390, height: 844 });
  const b = d.locator('.btn.gold').first(); await b.click(); assert(await p.locator('.mine').count() === 0, 'sin segunda confirmación'); await b.click(); await espera(1800);
  const c = plan0(u).custom; assert(c && c.v === 2 && c.programa && c.per.n >= 4, JSON.stringify(c).slice(0, 200)); assert(hist(u).some(e => e.ej === E1 && e.s[0][0] === 60), 'se perdió el historial');
  await ir(p, 'programas'); assert(/programa/i.test(await p.locator('#programas').textContent()) && await p.locator('#progDetalle').textContent() === '', 'el detalle sigue abierto'); await fin(x);
});
test('W3 quien ya entrenaba sigue con sus seis semanas; una rutina propia antigua se abre igual', async () => {
  const u = L.nuevoUsuario(); semilla(u, 1, { '1|0|0': { kg: '60', reps: '8', ok: true } }); const x = await movil(u, 'plan'); assert(await x.p.locator('#weeks button, .wk').count() >= 6 && /descarga/i.test(await x.p.locator('#plan').textContent()), 'perdió su descarga'); await fin(x);
  const v = L.nuevoUsuario(), ex = [['Press inclinado con barra a 30°', 'Pecho superior', 4, '6–8', '1–2', '3-1-1', '2–3 min', 'T', 'Press inclinado con mancuernas', 1, '']];
  semilla(v, 0, { over: {}, custom: { nombre: 'Mi rutina vieja', dias: [{ n: 1, t: 'Pecho', s: 'Pecho', dur: '70 min', p: true, obj: 'O', wu: ['a'], k: ['b'], fr: 'c', fin: 'FST-7 en polea', ex }] } }); semilla(v, 2, { '1|0|0': { kg: '62.5', reps: '7', ok: true } });
  const y = await movil(v, 'plan'); const t = await y.p.locator('#plan').textContent(); assert(t.includes('Mi rutina vieja') && t.includes('FST-7 en polea') && /descarga/i.test(t), t.slice(0, 300)); await y.p.locator('#weeks .wk').nth(1).click(); assert(await tarjeta(y.p).locator('input[aria-label$="kilos"]').first().inputValue() === '62.5', 'se perdió la serie'); await fin(y);
});
test('W4 cuenta nueva: bloque sin descarga por calendario, duración de 4 a 12 semanas y la semana 12 se guarda', async () => {
  const x = await movil(undefined, 'plan'), p = x.p; assert(!/Descarga/.test(await p.locator('#weeks').textContent()), 'descarga impuesta'); await p.locator('.wk-dur select').selectOption('12'); await espera(300);
  await p.locator('#weeks .wk').nth(11).click(); await serie(p, 0, '50', '8'); await espera(1800);
  const f = sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 12', [x.u.id])[0]; assert(f && f.datos.includes('"50"'), 'no guardó la semana 12'); await p.reload(); await listo(p); await ir(p, 'plan'); assert(/Semana 12/.test(await p.locator('#phase').textContent()), 'volvió a otra semana'); assert(await tarjeta(p).locator('input[aria-label$="kilos"]').first().inputValue() === '50', 'no se recuperó'); await fin(x);
});
test('W5 sesión con menos tiempo: se propone, se acepta solo para hoy y se deshace', async () => {
  const x = await movil(undefined, 'plan'), p = x.p, series = () => p.locator('#exList .tick').count(), antes = await series();
  await p.locator('.adaptar summary').click(); await p.locator('.adaptar').getByRole('button', { name: '30 min' }).click(); assert(await series() === antes, 'cambió sin confirmar'); assert(/Propuesta para 30 minutos/.test(await p.locator('.adaptar').textContent()));
  await p.locator('.adaptar').getByRole('button', { name: 'Usar solo hoy' }).click(); await espera(1500); assert(await series() < antes && Object.keys(over(x.u)).some(k => k.startsWith('ses|')), 'no se aplicó'); assert(!plan0(x.u).custom, 'tocó el programa');
  await p.locator('.adaptar').getByRole('button', { name: 'Volver a la sesión completa' }).click(); assert(await series() === antes, 'no volvió'); await fin(x);
});
test('W6 máquina ocupada: el sustituto vale solo por hoy y sus series van a su nombre', async () => {
  const x = await movil(undefined, 'plan'), p = x.p, c = tarjeta(p), era = (await c.locator('.ex-name').textContent()).trim(); await c.locator('.ocupado summary').click(); const b = c.locator('.ocupado .acciones button').first(), nuevo = await b.textContent(); await b.click(); await espera(300);
  assert((await tarjeta(p).locator('.ex-name').textContent()).includes(nuevo) && nuevo !== era, 'no cambió'); await serie(p, 0, '30', '10'); await espera(1600); assert(hist(x.u).length === 1 && hist(x.u)[0].ej === porNombre[nuevo].id, JSON.stringify(hist(x.u)));
  await p.locator('#weeks .wk').nth(1).click(); assert((await tarjeta(p).locator('.ex-name').textContent()).includes(era), 'siguió cambiado otra semana'); await fin(x);
});
test('W7 semana con menos días: propone qué sesiones hacer y se puede volver atrás', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(0)); semilla(u, 1, { '1|0|0': { kg: '60', reps: '8', ok: true, f: hace(0), ej: E1 } }); const x = await movil(u), p = x.p, c = () => p.locator('#hoy .reorg'); await c().getByRole('button', { name: '2 sesiones' }).click(); assert(/Haz:/.test(await c().textContent()));
  await c().getByRole('button', { name: 'Reorganizar esta semana' }).click(); await espera(1500); assert(/Semana reorganizada/.test(await c().textContent()) && over(u)['orden|1'], JSON.stringify(over(u))); await c().getByRole('button', { name: 'Volver al orden normal' }).click(); await espera(1500); assert(!over(u)['orden|1'], 'no se deshizo'); await fin(x);
});
test('W8 un ejercicio estancado genera una propuesta con motivo; nada cambia hasta aplicarla y rechazarla la calla', async () => {
  const sembrar = u => { for (let i = 1; i <= 7; i++) guardar(u, hace(i * 5), { obj: '8–10', w: 1, s: [[60, 9, 2], [60, 9, 2], [60, 8, 2]] }); }; const u = L.nuevoUsuario(); sembrar(u);
  const x = await movil(u, 'recomendaciones'), p = x.p, c = p.locator('.cambios'); const t = await c.textContent(); assert(/Press inclinado/.test(t) && await c.getByRole('button', { name: 'Aplicar a mi plan' }).count() === 1, t); assert(!Object.keys(over(u)).some(k => k === '1|0'), 'cambió solo');
  await c.getByRole('button', { name: 'Aplicar a mi plan' }).click(); await espera(1500); assert(over(u)['1|0'] && over(u)['dec|cambio-' + E1].a === 'si', JSON.stringify(over(u))); assert(hist(u).length === 7, 'tocó el historial'); await fin(x);
  const v = L.nuevoUsuario(); sembrar(v); const y = await movil(v, 'recomendaciones'); await y.p.locator('.cambios').getByRole('button', { name: 'Mantenerlo' }).click(); await espera(1500); assert(!over(v)['1|0'] && !(await y.p.locator('.cambios').getByRole('button', { name: 'Aplicar a mi plan' }).count()), 'insiste'); await fin(y);
});
test('W8b si toca bajar el peso no se propone además cambiar el programa', async () => {
  const u = L.nuevoUsuario(); for (let i = 1; i <= 7; i++) guardar(u, hace(i * 5), { s: [[60, 5, 0], [60, 5, 0], [60, 4, 0]] }); const x = await movil(u, 'recomendaciones');
  const t = await x.p.locator('#recBody').textContent(); assert(/baj/i.test(t) && !(await x.p.getByRole('button', { name: 'Aplicar a mi plan' }).count()), t); await fin(x);
});
test('W8c las claves de la ficha son las de ese movimiento', async () => {
  const x = await movil(undefined, 'biblioteca'), ver = async n => { await x.p.locator('#biblioteca').getByLabel('Buscar').fill(n); await x.p.locator('#biblioteca').getByRole('button', { name: n }).first().click(); return x.p.locator('#bibFicha .claves').textContent(); };
  assert(!/hacia la cadera, no hacia arriba/.test(await ver('Remo abierto con mancuernas para hombro posterior')), 'claves de remo de espalda'); assert(/hacia la cadera/.test(await ver('Remo con barra')), 'perdió las suyas'); assert(!/respaldo/.test(await ver('Pantorrilla en prensa')), 'claves de la prensa'); await fin(x);
});
test('W9 sin autorización ni se pregunta la recuperación ni se usa la molestia, y nada de eso queda en el dispositivo', async () => {
  const x = await movil(undefined, 'generador'), p = x.p; assert(await p.locator('#gRecup').count() === 0, 'pregunta sin permiso'); await p.selectOption('#gLes', 'hombro'); await p.locator('#genForm').evaluate(f => f.requestSubmit()); assert(await p.locator('#genOut .gday').count() === 0, 'usó la molestia'); await espera(1200);
  assert(!/hombro|\bles\b|recup(?!-borrada)/.test(await p.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))), 'quedó guardada: ' + await p.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))); await fin(x);
});
test('W10 programas, generador, perfil y plan pasan axe en los dos temas y no desbordan de 320 a 1280 px', async () => {
  const x = await movil(undefined, 'programas'), p = x.p, mal = []; await p.locator('.pg-item').first().click(); await ir(p, 'generador'); await p.locator('#genForm').evaluate(f => f.requestSubmit()); await p.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
  for (const w of [320, 375, 390, 430, 1280]) { await p.setViewportSize({ width: w, height: 844 }); for (const h of ['programas', 'generador', 'perfil', 'plan']) { await ir(p, h); const s = await p.evaluate(() => document.documentElement.scrollWidth); if (s > w) mal.push(h + ' desborda a ' + w + ': ' + s); } }
  await p.setViewportSize({ width: 390, height: 844 }); for (const t of ['dark', 'light']) for (const h of ['programas', 'generador', 'perfil', 'plan']) { await p.evaluate(t => { document.documentElement.dataset.theme = t; }, t); await ir(p, h);
    mal.push(...await p.evaluate(async ([h, t]) => (await axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa'] })).violations.flatMap(v => v.nodes.slice(0, 2).map(n => h + ' ' + t + ' ' + v.id + ' ' + n.target.join(' ') + ' ' + (n.any[0] || {}).message)), [h, t])); }
  assert(!mal.length, mal.join(' | ')); await fin(x);
});
