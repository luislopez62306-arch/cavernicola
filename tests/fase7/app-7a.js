// Fase 7A en el navegador: editor de programas, lugares de entrenamiento, porcentajes y adaptación de la sesión.
const L = require('../fase4/comun'), { test, assert, sql, fecha, espera, listo, abrir, entrada, clave, E1, sinErrores } = L;
const hace = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const plan0 = u => JSON.parse((sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0] || { datos: '{}' }).datos), sem = (u, w) => JSON.parse((sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = ?', [u.id, w])[0] || { datos: '{}' }).datos);
const semilla = (u, w, d) => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, w, JSON.stringify(d), fecha()]);
const hist = u => sql('SELECT clave, datos FROM entrenos WHERE usuario_id = ?', [u.id]).map(f => Object.assign(JSON.parse(f.datos), { clave: f.clave }));
const ir = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await espera(350); };
const movil = async (u, ancla = 'plan') => { const x = await abrir(Object.assign(u, { vistas: true })); await x.p.setViewportSize({ width: 390, height: 844 }); await ir(x.p, ancla); return x; };
const fin = async x => { sinErrores(x); await x.ctx.close(); };
const DIA = '#editorBody .ed-dia';

test('E1 editor: ordenar días y ejercicios conserva cada serie con su ejercicio, sin duplicar el historial', async () => {
  const u = L.nuevoUsuario(); semilla(u, 1, { '1|0|0': { kg: '60', reps: '8', r: '8', ok: true, f: hace(3), ej: E1 }, '1|0|1': { kg: '60', r: '7', ok: true, f: hace(3), ej: E1 } });
  const x = await movil(u), p = x.p; await p.click('#btnEditar'); await espera(300); assert(await p.locator(DIA).count() === 6, 'días');
  const primero = await p.locator(DIA).nth(0).locator('.ed-nom b').first().textContent();
  await p.locator(DIA).nth(0).getByRole('button', { name: 'Bajar ' + primero }).click(); await p.locator(DIA).nth(0).getByRole('button', { name: 'Atrasar el día 1' }).click(); await espera(200);
  assert(await p.locator(DIA).nth(1).locator('.ed-nom b').nth(1).textContent() === primero, 'no se movió'); assert(!plan0(u).custom, 'cambió antes de guardar');
  await p.click('#edGuardar'); await espera(2500); const c = plan0(u).custom; assert(c && c.dias[1].ex[1][0] === primero && !c.v, 'no se guardó o cambió el método: ' + JSON.stringify(c).slice(0, 120));
  const s = sem(u, 1); assert(s['2|1|0'] && s['2|1|0'].kg === '60' && s['2|1|1'].r === '7' && !s['1|0|0'], JSON.stringify(s)); const h = hist(u).filter(e => e.ej === E1); assert(h.length === 1 && h[0].s.length === 2 && h[0].d === 2, 'historial duplicado: ' + JSON.stringify(h.map(e => e.clave)));
  await p.reload(); await listo(p); await ir(p, 'plan'); assert(await p.locator('#days button').nth(1).textContent().then(t => /Pecho pesado/.test(t))); await fin(x);
});
test('E2 editor: quitar un ejercicio archiva sus series; añadir y sustituir funciona; RIR peligroso se rechaza', async () => {
  const u = L.nuevoUsuario(); semilla(u, 1, { '1|0|0': { kg: '70', r: '6', ok: true, f: hace(2), ej: E1 } }); const x = await movil(u), p = x.p; await ir(p, 'editor'); await p.getByRole('button', { name: 'Editar mi plan' }).last().click(); await espera(300);
  const d = p.locator(DIA).nth(0), li = d.locator('.ed-ej').first(), rir = li.locator('.ed-campos input').nth(2); await rir.fill('0'); await rir.press('Tab'); assert(await rir.getAttribute('aria-invalid') === 'true' && /2 repeticiones/.test(await li.textContent()), 'acepta RIR 0 con barra');
  await li.locator('.ed-campos input').nth(0).fill('99'); await li.locator('.ed-campos input').nth(0).press('Tab'); assert(await li.locator('.ed-campos input').nth(0).getAttribute('aria-invalid') === 'true');
  await li.getByRole('button', { name: /^Quitar / }).click(); await d.locator('.ed-ej').first().locator('.ed-cambiar summary').click(); await espera(150); const nuevo = (await d.locator('.ed-cambiar .btn').first().evaluate(b => b.firstChild.textContent)); await d.locator('.ed-cambiar .btn').first().click();
  await d.locator(':scope > div .ed-busca input').last().fill('Curl de muñeca con barra'); await d.locator(':scope > div .ed-busca input').last().press('Tab'); await espera(200);
  const noms = await d.locator('.ed-nom b').allTextContents(); assert(noms[0] === nuevo && noms[noms.length - 1].startsWith('Curl de muñeca'), noms.join(' | ')); assert(/min/.test(await d.locator('.ed-min').textContent()) && await p.locator('#edResumen .mbars li').count() > 5, 'sin resumen');
  await p.click('#edGuardar'); await espera(2500); const c = plan0(u).custom; assert(c.dias[0].ex[0][0] === nuevo, 'sustitución'); assert(hist(u).some(e => e.ej === E1 && e.s[0][0] === 70), 'se perdió la serie'); assert(!Object.keys(sem(u, 1)).includes('1|0|0'), 'la serie quedó en otro ejercicio'); await fin(x);
});
test('E3 una rutina generada se puede editar antes de usarla y el plan no cambia hasta confirmarlo', async () => {
  const u = L.nuevoUsuario(), x = await movil(u, 'generador'), p = x.p; await p.locator('#genForm').evaluate(e => e.requestSubmit()); await p.locator('#genOut .gday').first().waitFor(); await p.getByRole('button', { name: 'Editar antes de usarla' }).click(); await espera(300);
  await p.locator('#editorBody .ed-cab input').fill('Mi rutina propia'); await p.locator('#editorBody .ed-cab input').press('Tab'); await espera(900); assert(!plan0(u).custom, 'cambió el plan'); await p.click('#edGuardar'); await espera(1800);
  const c = plan0(u).custom; assert(c && c.nombre === 'Mi rutina propia' && c.v === 2 && c.per.n >= 4, JSON.stringify(c).slice(0, 200)); await fin(x);
});
test('L1 gimnasio y casa guardan su equipo; un día en casa cambia solo ese día y se deshace', async () => {
  const u = L.nuevoUsuario(), x = await movil(u, 'progreso'), p = x.p; await p.locator('#mtPrefs summary').click(); await p.selectOption('#mtLugar', 'casa'); const marca = await p.locator('#mtPrefs .mt-eq input:checked').count(); assert(marca === 2, 'equipo de casa de partida: ' + marca);
  await p.selectOption('#mtLugar', 'gym'); assert(await p.locator('#mtPrefs .mt-eq input:not(:checked)').count() === 0, 'el gimnasio perdió su equipo'); await p.check('#mtPct'); await p.locator('#mtPrefs').getByRole('button', { name: 'Guardar ajustes' }).click(); await espera(1500);
  let o = plan0(u).over; assert(o.lugares.act === 'gym' && o.lugares.casa.length === 3 && !o.lugares.gym && o.motor.pct === 1, JSON.stringify(o)); await ir(p, 'plan'); await p.locator('.adaptar summary').click(); await p.getByRole('button', { name: 'Hoy entreno en casa' }).click(); await espera(200);
  assert(/Propuesta con tu equipo de casa/.test(await p.locator('.adaptar').textContent())); assert(!Object.keys(plan0(u).over).some(k => k.startsWith('ses|')), 'se aplicó sin confirmar'); await p.locator('.adaptar').getByRole('button', { name: 'Usar solo hoy' }).click(); await espera(1500);
  o = plan0(u).over; const k = Object.keys(o).find(q => q.startsWith('ses|')); assert(k && o[k].lugar === 'casa' && Object.keys(o[k].sub).length >= 2, JSON.stringify(o)); assert(await p.locator('#exList .ex .sug-eq').count() === 0, 'avisa de equipo que falta'); assert(!o['1|0'], 'cambió el plan');
  await p.getByRole('button', { name: 'Volver a la sesión completa' }).click(); await espera(1500); assert(!Object.keys(plan0(u).over).some(q => q.startsWith('ses|'))); await fin(x);
});
test('L2 los porcentajes aparecen solo al pedirlos y explican de dónde salen', async () => {
  const u = L.nuevoUsuario(); [21, 14, 7].forEach((n, i) => { const e = entrada(hace(n), { s: [[80, 8, 2], [80, 8, 2], [80, 7, 2], [80, 7, 2]], obj: '6–8', np: 4, w: 1 }); sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(hace(n), 1, e.ej), JSON.stringify(e), fecha()]); });
  const x = await movil(u), p = x.p, s = p.locator('#exList .ex').first().locator('.sug'); assert(!/% de tu fuerza/.test(await s.textContent())); await ir(p, 'progreso'); await p.locator('#mtPrefs summary').click(); await p.check('#mtPct'); await p.locator('#mtPrefs').getByRole('button', { name: 'Guardar ajustes' }).click(); await espera(400); await ir(p, 'plan');
  const t = await s.textContent(); assert(/% de tu fuerza estimada/.test(t) && /No hace falta probar tu máximo/.test(t), t); await fin(x);
});
