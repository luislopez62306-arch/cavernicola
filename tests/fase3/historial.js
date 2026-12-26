// H. El historial no tiene un límite silencioso: se avisa, se pagina y no se pierde nada.
const L = require('./comun'); const { test, assert, sql, logueado, espera, clave, lote, filas, sembrar, conConfig, fechaN, entrada, sinErrores } = L;
const sesiones = p => p.evaluate(() => (window.forjaInforme().ejercicios.find(e => e.id === 'press-banca-inclinado') || {}).sesiones || 0);

test('H1 pasado el límite de la cuenta se dice qué no entró; corregir y quitar siguen funcionando', () => conConfig({ entrenos_max: 5 }, async () => {
  const { u, c } = await logueado();
  const r = await c.api({ hist: lote(0, 8) });
  assert(r.status === 200 && filas(u) === 5, `estado ${r.status}, filas ${filas(u)}`);
  assert(r.json.rechazadas && r.json.rechazadas.length === 3 && r.json.hist_max === 5 && r.json.hist_total === 5, JSON.stringify(r.json));
  const k = clave(fechaN(0)); await c.api({ hist: { [k]: entrada(fechaN(0), { s: [[99, 5, 1]] }) } });
  assert(JSON.parse(sql('SELECT datos FROM entrenos WHERE usuario_id = ? AND clave = ?', [u.id, k])[0].datos).s[0][0] === 99, 'no dejó corregir');
  await c.api({ hist: { [k]: null } }); assert(filas(u) === 4, 'no dejó quitar');
}));
test('H2 ya no hay tope de 5000: la sesión 5001 se guarda', async () => {
  const { u, c } = await logueado(); sembrar(u, 5000);
  const r = await c.api({ hist: lote(6000, 1) }); assert(r.status === 200 && filas(u) === 5001, `filas ${filas(u)}`);
  assert(!r.json.rechazadas, JSON.stringify(r.json));
});
test('H3 un envío con más registros de los admitidos se rechaza entero, no se recorta', async () => {
  const { u, c } = await logueado();
  const r = await c.api({ hist: lote(0, 501) }); assert(r.status === 413 && filas(u) === 0, `estado ${r.status}, filas ${filas(u)}`);
});
test('H4 la lectura va por páginas, sin huecos ni duplicados, y cada quien solo lo suyo', () => conConfig({ entrenos_pagina: 7 }, async () => {
  const a = await logueado(), b = await logueado(); sembrar(a.u, 20);
  let d = await a.c.leer(); const todo = Object.keys(d.hist); let n = 1, mas = d.hist_mas;
  assert(todo.length === 7 && mas && d.hist_total === 20, `primera página ${todo.length}, total ${d.hist_total}`);
  while (mas) { d = JSON.parse((await a.c.req('api/progreso.php?hist_desde=' + encodeURIComponent(mas))).text); todo.push(...Object.keys(d.hist)); mas = d.hist_mas; n++; assert(!d.progreso, 'la página repite todo el registro'); }
  assert(n === 3 && todo.length === 20 && new Set(todo).size === 20, `páginas ${n}, claves ${todo.length}`);
  const ajena = JSON.parse((await b.c.req('api/progreso.php?hist_desde=a')).text); assert(Object.keys(ajena.hist).length === 0, 'otra cuenta lee el historial');
  assert((await new L.Cliente().req('api/progreso.php?hist_desde=a')).status === 401);
}));
test('H5 la app junta todas las páginas antes de calcular sugerencias', () => conConfig({ entrenos_pagina: 7 }, async () => {
  const u = L.nuevoUsuario(); sembrar(u, 30); const a = await L.abrir(u);
  assert(await sesiones(a.p) === 30, 'sesiones: ' + await sesiones(a.p)); sinErrores(a); await a.ctx.close();
}));
test('H6 con la cuenta llena la app avisa, conserva la sesión en el dispositivo y la envía cuando cabe', async () => {
  const u = L.nuevoUsuario(); sembrar(u, 3); let a;
  await conConfig({ entrenos_max: 3 }, async () => {
    a = await L.abrir(u); const p = a.p, card = p.locator('#exList .ex').first();
    await card.locator('input[aria-label$="kilos"]').first().fill('60'); await card.locator('input[aria-label$="repeticiones"]').first().fill('9'); await card.locator('.tick').first().click();
    await p.waitForFunction(() => /límite/i.test(document.querySelector('#histLleno')?.textContent || ''), null, { timeout: 8000 });
    assert(filas(u) === 3, 'filas ' + filas(u));
    assert(/límite/i.test(await p.locator('#saveState').textContent()), 'el estado dice que está guardado');
    assert(await p.evaluate(id => !!localStorage.getItem('rir-pend-' + id), u.id), 'no quedó en el dispositivo');
    await p.reload(); await p.waitForFunction(() => !!document.querySelector('#histLleno')); assert(await sesiones(p) === 4, 'al recargar no se ve: ' + await sesiones(p));
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#histLleno').getByRole('button', { name: /Descargar/ }).click()]);
    assert(JSON.parse(L.fs.readFileSync(await dl.path(), 'utf8')).sesiones.length === 1, 'descarga incompleta');
  });
  await a.p.reload(); await L.listo(a.p); await espera(400);
  assert(filas(u) === 4 && !(await a.p.locator('#histLleno').isVisible()), `no se envió al caber: filas ${filas(u)}`); sinErrores(a); await a.ctx.close();
});
test('H7 cerca del límite se avisa antes de llegar', () => conConfig({ entrenos_max: 10 }, async () => {
  const u = L.nuevoUsuario(); sembrar(u, 9); const a = await L.abrir(u);
  await a.p.waitForFunction(() => /9 de 10/.test(document.querySelector('#histLleno')?.textContent || ''), null, { timeout: 8000 });
  sinErrores(a); await a.ctx.close();
}));
test('H8 exportar entrega todas las sesiones aunque haya muchas páginas', async () => {
  const { u, c } = await logueado(); sembrar(u, 2500);
  const r = await c.form('exportar.php', { csrf: await c.csrf('cuenta.php') });
  const j = JSON.parse(r.text); assert(j.historial_ejercicios.length === 2500 && j.historial_ejercicios[0].datos.ej === L.E1 && j.cuenta.email === u.email, 'exportadas ' + j.historial_ejercicios?.length);
});
test('H9 en el artefacto el historial se reparte en varios documentos: nada se cae por antiguo', async () => {
  const { chromium } = require('playwright'); global.navegador = global.navegador || await chromium.launch();
  const ctx = await global.navegador.newContext(); await ctx.addInitScript(() => { try { localStorage.setItem('ui-vista-completa', '1'); } catch (e) {} }); const p = await ctx.newPage(), errores = []; p.on('pageerror', e => errores.push(e.message));
  // Doble de window.claude: los documentos viven en localStorage
  await p.addInitScript(() => {
    const leer = k => localStorage.getItem('doc:' + k);
    window.claude = { use: async q => q === 'user' ? { id: async () => 'u1' } : q === 'db' ? { doc: k => ({
      get: async () => ({ exists: leer(k) !== null, data: () => JSON.parse(leer(k)) }), set: async v => localStorage.setItem('doc:' + k, JSON.stringify(v)) }) } : null };
  });
  await ctx.route(L.B + '__artefacto__', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8">' + L.fs.readFileSync(L.ROOT + '/tools/dist/forja.html', 'utf8') }));
  await p.goto(L.B + '__artefacto__'); await p.waitForFunction(() => /Guardado en tu cuenta/.test(document.querySelector('#saveState').textContent));
  await p.evaluate(h => { localStorage.setItem('doc:data/users/u1/historial', JSON.stringify({ json: JSON.stringify(h) })); }, lote(0, 1500));
  await p.reload(); await p.waitForFunction(() => /Guardado en tu cuenta/.test(document.querySelector('#saveState').textContent));
  const card = p.locator('#exList .ex').first();
  await card.locator('input[aria-label$="kilos"]').first().fill('60'); await card.locator('input[aria-label$="repeticiones"]').first().fill('9'); await card.locator('.tick').first().click();
  await espera(1800);
  const guardadas = await p.evaluate(() => Object.keys(localStorage).filter(k => /^doc:data\/users\/u1\/historial(-\d+)?$/.test(k)).map(k => Object.keys(JSON.parse(JSON.parse(localStorage.getItem(k)).json)).length));
  assert(guardadas.reduce((a, b) => a + b, 0) === 1501 && Math.max(...guardadas) <= 600, 'por documento: ' + guardadas);
  await p.evaluate(() => localStorage.removeItem('forja-v1'));   // otro dispositivo: solo los documentos
  await p.reload(); await p.waitForFunction(() => /Guardado en tu cuenta/.test(document.querySelector('#saveState').textContent)); await espera(300);
  assert(await sesiones(p) === 1501, 'al volver: ' + await sesiones(p)); assert(!errores.length, errores.join()); await ctx.close();
});
