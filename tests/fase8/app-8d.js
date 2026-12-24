// Fase 8.5: arranque de una cuenta nueva, orden del coach, topes con aviso, HEIC, sin conexión y modo claro/oscuro. Datos ficticios.
const U = require('./util'), { test, assert, sql, logueado, hace, permitir, espera, movil, ir, fin, plan0, sube, gd } = U, fs = require('fs'), path = require('path');
const heic = () => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(200, 7)]);
test('UX1 cuenta nueva: lo primero es armar la rutina con tres datos, y la original dice para quién es', async () => {
  const { u } = await logueado(), x = await movil(u, 'hoy'), p = x.p; const t = await p.locator('#hoyBody > article').evaluateAll(l => l.map(a => a.querySelector('h3').textContent)); assert(t[0] === 'Arma tu rutina', t.join('|'));
  assert(/6 días, nivel intermedio o avanzado/.test(await p.locator('.hoy-card').textContent())); await p.locator('.rapido').getByRole('button', { name: '2', exact: true }).click(); await p.selectOption('#rapEq', 'mancuernas'); await p.getByRole('button', { name: 'Crear mi rutina' }).click(); await espera(2300);
  const o = plan0(u).custom || {}; assert(o.dias && o.dias.length === 2 && o.nivel === 'principiante', JSON.stringify(plan0(u)).slice(0, 300)); await ir(p, 'hoy'); assert(!/Arma tu rutina/.test(await p.locator('#hoyBody').textContent()) && !/rutina original/.test(await p.locator('#hoyBody').textContent()));
  await p.reload(); await espera(700); assert(/Día 1/.test(await p.locator('.hoy-card').textContent())); await fin(x);
});
test('UX2 coach: la conversación va primero, no hay rutina de ejemplo ni botones que no hacen nada, y un envío vacío se explica', async () => {
  const { u } = await logueado({ plan: 'pro' }), x = await movil(u, 'coach'), p = x.p; const y = async s => (await p.locator(s).boundingBox()).y; assert(await y('#coach') < await y('#generador'), 'el generador tapa la conversación');
  assert(await p.locator('#genOut .gday').count() === 0 && /ninguna rutina/.test(await p.locator('#genOut').textContent())); assert(!await p.locator('#genAI').isVisible(), 'botón de IA sin función a la vista'); await p.getByRole('button', { name: 'Enviar', exact: true }).click(); assert(/Escribe tu pregunta/.test(await p.locator('#coach').textContent()) && await p.evaluate(() => document.activeElement.id) === 'coachTexto'); await fin(x);
});
test('UX3 elegir más músculos de los permitidos avisa en vez de no responder', async () => {
  const { u } = await logueado(), x = await movil(u, 'generador'), f = x.p.locator('fieldset', { hasText: 'Músculos prioritarios' }).first(); for (const m of ['Pecho', 'Dorsal', 'Hombro', 'Glúteo']) await f.locator('.chip', { hasText: m }).first().click(); assert(/Ya elegiste 3/.test(await f.textContent()) && await f.locator('[aria-pressed=true]').count() === 3, await f.textContent()); await fin(x);
});
test('UX4 una foto HEIC que el navegador no abre se explica y no se sube; el servidor tampoco la guarda', async () => {
  const { u, c } = await logueado(); permitir(u, 'fotos'); const r = await sube(c, heic(), { nombre: 'IMG_1.HEIC' }); assert(r.status === 422 && /HEIC/.test(r.text) && /compatible/.test(r.text), r.text); assert(sql('SELECT id FROM fotos WHERE usuario_id = ?', [u.id]).length === 0);
  const x = await movil(u, 'evolucion'), p = x.p; await p.locator('#fotoArchivo').waitFor(); let envios = 0; p.on('request', q => { if (q.method() === 'POST' && /api\/fotos/.test(q.url())) envios++; }); await p.setInputFiles('#fotoArchivo', { name: 'IMG_1.HEIC', mimeType: 'image/heic', buffer: heic() }); await p.getByRole('button', { name: 'Guardar foto' }).click(); await espera(500); assert(/HEIC/.test(await p.locator('#evolucion').textContent()) && envios === 0, envios + ' envíos');
  await p.setInputFiles('#fotoArchivo', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: gd(400, 500) }); await p.getByRole('button', { name: 'Guardar foto' }).click(); await p.locator('#evolucion', { hasText: 'Foto guardada' }).waitFor({ timeout: 8000 }); assert(envios === 1, 'envíos: ' + envios); await fin(x);
});
test('UX5 sin conexión se puede cambiar de vista, anotar y cerrar el día; al volver llega todo', async () => {
  const { u } = await logueado(); U.semilla(u, 0, { over: {} }); const x = await movil(u, 'plan'), p = x.p; await x.ctx.setOffline(true); for (const v of ['hoy', 'biblioteca', 'progreso', 'programas', 'plan']) { await ir(p, v); assert(await p.locator('#' + v).isVisible(), v); }
  const s = p.locator('#exList .set').first(); await s.locator('input').nth(0).fill('60'); await s.locator('input').nth(1).fill('8'); await s.locator('.tick').click(); await espera(800); await x.ctx.setOffline(false); await espera(3500); assert(JSON.stringify(U.sem(u, 1)).includes('"60"'), JSON.stringify(U.sem(u, 1)).slice(0, 200)); await x.ctx.close();
});
test('UX6 abrir la app sin conexión desde cero muestra una página que lo explica, sin datos de nadie', async () => {
  const h = fs.readFileSync(path.join(U.APP, 'public/offline.html'), 'utf8'); assert(/Sin conexión/.test(h) && /Reintentar/.test(h) && !/@|csrf/i.test(h)); const sw = fs.readFileSync(path.join(U.APP, 'public/sw.js'), 'utf8'), v = [...new Set([...sw.matchAll(/\?v=(\d+)/g)].map(m => m[1]))], a = [...new Set([...(fs.readFileSync(path.join(U.APP, 'public/app.php'), 'utf8') + fs.readFileSync(path.join(U.APP, 'src/layout.php'), 'utf8')).matchAll(/\?v=(\d+)/g)].map(m => m[1]))]; assert(v.length === 1 && a.length === 1 && v[0] === a[0], v + ' ' + a); assert(/includes\('\/api\/'\)/.test(sw), 'guardaría respuestas de la API');
});
