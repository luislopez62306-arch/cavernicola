// Bloque 4B: inicio, barra inferior, modo enfocado, registro rápido, biblioteca, calendario, recomendaciones.
const L = require('./comun'); const { test, assert, sql, espera, sinErrores, listo, abrir, B, ROOT, fs, entrada, clave, E1 } = L;
const hoy = () => new Date().toISOString().slice(0, 10);
const hace = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const guardar = (u, f, s) => sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(f), JSON.stringify(entrada(f, { s })), '2026-01-01 00:00:00']);
/** Abre la app en un móvil, con la interfaz por vistas (la normal). */
async function movil(u = L.nuevoUsuario(), ancho = 390) {
  const x = await abrir(Object.assign(u, { vistas: true })); await x.p.setViewportSize({ width: ancho, height: 800 });
  await x.p.goto(B + 'app.php'); await listo(x.p); await espera(300); return Object.assign(x, { u });
}
const barra = p => p.getByRole('navigation', { name: 'Navegación inferior' });
const visibles = p => p.evaluate(() => ['hoy', 'plan', 'progreso', 'coach', 'biblioteca', 'calendario', 'mas'].filter(id => { const e = document.getElementById(id); return e && e.getClientRects().length; }));
const series = u => sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 1', [u.id]).flatMap(f => Object.entries(JSON.parse(f.datos)).filter(([k, v]) => !/\|9\d\|/.test(k) && v.ok).map(([k, v]) => v));

test('E1 barra inferior: cinco destinos y solo se ve la vista elegida', async () => {
  const x = await movil();
  assert(JSON.stringify(await barra(x.p).getByRole('link').allTextContents()) === JSON.stringify(['Hoy', 'Entrenar', 'Progreso', 'Coach', 'Más']), 'destinos');
  assert(JSON.stringify(await visibles(x.p)) === '["hoy"]', 'inicio: ' + await visibles(x.p));
  await barra(x.p).getByRole('link', { name: 'Progreso' }).click(); await espera(200);
  assert((await visibles(x.p)).join() === 'progreso,calendario' && await barra(x.p).getByRole('link', { name: 'Progreso' }).getAttribute('aria-current') === 'page', 'progreso: ' + await visibles(x.p));
  await x.p.goBack(); await espera(300); assert((await visibles(x.p)).join() === 'hoy', 'atrás: ' + await visibles(x.p));
  sinErrores(x); await x.ctx.close();
});
test('E2 «Hoy» muestra el entrenamiento del día y lleva al modo enfocado, un ejercicio cada vez', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(7), [[60, 8, 2]]);   // con registros; a una cuenta nueva se le ofrece antes armar su rutina (fase 8, UX1)
  const x = await movil(u); const h = x.p.locator('#hoy');
  assert(await h.locator('#hoyBody > *').first().evaluate(e => e.classList.contains('hoy-card')), 'lo primero de «Hoy» debe ser el entrenamiento');
  assert(/Día 1/.test(await h.textContent()) && await h.locator('.hoy-ej li').count() >= 4, await h.textContent());
  await h.getByRole('button', { name: 'Empezar entrenamiento' }).click(); await espera(300);
  const unaTarjeta = () => x.p.evaluate(() => [...document.querySelectorAll('#exList > *')].filter(e => e.getClientRects().length).length);
  assert(await unaTarjeta() === 1, 'tarjetas visibles: ' + await unaTarjeta());
  const titulo = () => x.p.locator('#enfTitulo').textContent();
  assert(/Calentamiento/.test(await titulo()), await titulo());
  await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click(); assert(/Ejercicio 1 de \d/.test(await titulo()) && await unaTarjeta() === 1, await titulo());
  await x.p.keyboard.press('ArrowRight'); assert(/Ejercicio 2 de/.test(await titulo()), 'flecha: ' + await titulo());
  await x.p.getByRole('button', { name: 'Anterior', exact: true }).click(); assert(/Ejercicio 1 de/.test(await titulo()), 'anterior: ' + await titulo());
  await x.p.keyboard.press('Escape'); await espera(200);
  assert(!(await x.p.locator('#enfBarra').isVisible()) && await unaTarjeta() > 3, 'no salió'); sinErrores(x); await x.ctx.close();
});
test('E3 registro rápido: ajustar kilos y repeticiones, marcar, repetir la anterior y guardar en la cuenta', async () => {
  const x = await movil(); await x.p.locator('#hoy').getByRole('button', { name: 'Empezar entrenamiento' }).click();
  await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click();
  const card = x.p.locator('#exList .ex.enf-actual'); await card.locator('input[aria-label$="kilos"]').first().fill('60'); await card.locator('input[aria-label$="repeticiones"]').first().fill('8');
  const r = x.p.getByRole('group', { name: 'Registro rápido' });
  await r.getByRole('button', { name: 'Subir 2,5 kilos' }).click(); await r.getByRole('button', { name: 'Una repetición más' }).click();
  assert(await card.locator('input[aria-label$="kilos"]').first().inputValue() === '62,5' && await card.locator('input[aria-label$="repeticiones"]').first().inputValue() === '9', 'ajustes');
  await r.getByRole('button', { name: 'Serie hecha' }).click(); await x.p.locator('#restBar').waitFor({ state: 'visible' });
  await r.getByRole('button', { name: 'Como la anterior' }).click();
  assert(await card.locator('input[aria-label$="kilos"]').nth(1).inputValue() === '62,5', 'no copió: ' + await card.locator('input[aria-label$="kilos"]').nth(1).inputValue());
  await espera(2000); const s = series(x.u); assert(s.length === 1 && s[0].kg === '62,5' && s[0].r === '9', JSON.stringify(s)); sinErrores(x); await x.ctx.close();
});
test('E4 bienvenida: tres primeros pasos que se van marcando y se pueden ocultar', async () => {
  const x = await movil(); const onb = x.p.locator('#hoy .onb');
  assert(await onb.locator('li').count() === 3 && await onb.locator('li.hecho').count() === 0, await onb.textContent());
  await x.p.locator('#hoy').getByRole('button', { name: 'Empezar entrenamiento' }).click(); await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click();
  await x.p.locator('#exList .ex.enf-actual .tick').first().click(); await x.p.getByRole('button', { name: 'Salir del modo enfocado' }).click();
  await barra(x.p).getByRole('link', { name: 'Hoy' }).click(); await espera(300);
  assert(await onb.locator('li.hecho').count() === 2, 'pasos: ' + await onb.textContent());
  await onb.getByRole('button', { name: 'Ocultar' }).click(); await x.p.reload(); await listo(x.p); await espera(300);
  assert(await x.p.locator('#hoy .onb').count() === 0, 'volvió'); sinErrores(x); await x.ctx.close();
});
test('E5 biblioteca: buscar, filtrar por músculo y equipo, y abrir la ficha con claves e historial', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(14), [[60, 8, 2]]); guardar(u, hace(7), [[62.5, 8, 2]]);
  const x = await movil(u); await x.p.goto(B + 'app.php#biblioteca'); await espera(300);
  const bib = x.p.locator('#biblioteca'), cuenta = async () => Number((await bib.locator('#bibCuenta').textContent()).match(/\d+/)[0]);
  const todos = await cuenta(); assert(todos > 80, 'catálogo: ' + todos);
  await bib.getByLabel('Músculo').selectOption({ label: 'Pecho' }); const pecho = await cuenta(); assert(pecho > 3 && pecho < todos, 'pecho ' + pecho);
  await bib.getByLabel('Equipo').selectOption({ label: 'Mancuernas' }); assert(await cuenta() < pecho, 'mancuernas');
  await bib.getByLabel('Equipo').selectOption(''); await bib.getByLabel('Buscar').fill('inclinado con barra'); assert(await cuenta() >= 1, 'búsqueda');
  await bib.getByRole('button', { name: /Press inclinado con barra a 30°/ }).click();
  const ficha = bib.locator('#bibFicha');
  assert(await ficha.locator('.claves li').count() >= 3 && await ficha.locator('tbody tr').count() === 2 && /62,5/.test(await ficha.textContent()), await ficha.textContent());
  assert(await ficha.locator('svg[role="img"] circle').count() >= 2 && /aproximación/i.test(await ficha.textContent()), 'sin gráfica de fuerza');
  await bib.getByLabel('Buscar').fill('zzzz'); assert(await cuenta() === 0 && await bib.locator('.estado.vacio').isVisible(), 'vacío'); sinErrores(x); await x.ctx.close();
});
test('E6 calendario: marca los días entrenados, permite cambiar de mes y ver qué se hizo', async () => {
  const u = L.nuevoUsuario(); guardar(u, '2026-03-10', [[60, 8, 2]]);
  const x = await movil(u); await x.p.goto(B + 'app.php#calendario'); await espera(300);
  const cal = x.p.locator('#calendario'); await cal.getByLabel('Ir al mes').fill('2026-03');
  const dia = cal.getByRole('button', { name: /10 de marzo.*1 ejercicio/ }); assert(await dia.count() === 1, await cal.textContent());
  await dia.click(); assert(/Press inclinado.*60/s.test(await cal.locator('.cal-det').textContent()), await cal.locator('.cal-det').textContent());
  await cal.getByRole('button', { name: 'Mes anterior' }).click(); assert(/febrero/i.test(await cal.locator('.cal-mes').textContent()), 'mes'); sinErrores(x); await x.ctx.close();
});
test('E7 centro de recomendaciones: vacío al empezar; con historial, explica y lleva al ejercicio', async () => {
  const x = await movil(); await x.p.goto(B + 'app.php#recomendaciones'); await espera(300);
  const rec = x.p.locator('#recomendaciones'); assert(await rec.locator('.estado.vacio').isVisible(), await rec.textContent()); await x.ctx.close();
  const u = L.nuevoUsuario(); guardar(u, hace(7), [[60, 8, 2], [60, 8, 2], [60, 8, 2]]);
  const y = await movil(u); await y.p.goto(B + 'app.php#recomendaciones'); await espera(300);
  const item = y.p.locator('#recomendaciones .rec-item').first(); assert(/Press inclinado/.test(await item.textContent()) && /kg/.test(await item.textContent()), await item.textContent());
  await item.getByRole('button', { name: 'Ver en el entrenamiento' }).click(); await espera(500);
  assert((await visibles(y.p)).join() === 'plan' && await y.p.locator('#exList .sug').first().isVisible(), 'no llevó al entrenamiento'); sinErrores(y); await y.ctx.close();
});
test('E8 sin conexión: se avisa mientras dura y se quita al volver', async () => {
  const x = await movil(); const aviso = x.p.locator('#sinRed'); assert(!(await aviso.isVisible()), 'aviso de entrada');
  await x.ctx.setOffline(true); await aviso.waitFor({ state: 'visible', timeout: 3000 }); assert(/Sin conexión/.test(await aviso.textContent()));
  await x.ctx.setOffline(false); await aviso.waitFor({ state: 'hidden', timeout: 3000 }); await x.ctx.close();
});
test('E12 los avisos de la cuenta (cupo del historial) se ven en cualquier vista', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(7), [[60, 8, 2]]);
  await L.conConfig({ entrenos_max: 1 }, async () => {
    const x = await movil(u); await x.p.locator('#hoy').getByRole('button', { name: 'Empezar entrenamiento' }).click(); await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click();
    await x.p.locator('#exList .ex.enf-actual input[aria-label$="kilos"]').first().fill('60'); await x.p.getByRole('button', { name: 'Serie hecha' }).click();
    await x.p.locator('#histLleno').waitFor({ state: 'attached' }); await x.p.getByRole('button', { name: 'Salir del modo enfocado' }).click();
    for (const h of ['hoy', 'progreso', 'mas']) { await x.p.evaluate(h => { location.hash = h; }, h); await x.p.locator('#histLleno').waitFor({ state: 'visible', timeout: 8000 }); }
    sinErrores(x); await x.ctx.close();
  });
});
test('E13 en modo enfocado las series se ven sin desplazarse, también en un móvil pequeño', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(14), [[62.5, 7, 1]]); guardar(u, hace(7), [[62.5, 7, 1]]);
  for (const [w, h] of [[390, 780], [320, 640]]) {
    const x = await movil(u, w); await x.p.setViewportSize({ width: w, height: h });
    await x.p.locator('#hoy').getByRole('button', { name: /entrenamiento/ }).click(); await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click(); await espera(300);
    const fila = await x.p.locator('#exList .ex.enf-actual .set').first().boundingBox(), barraR = await x.p.locator('#enfRapido').boundingBox();
    assert(fila.y >= 0 && fila.y + fila.height <= barraR.y, w + '×' + h + ': la primera serie queda tapada (' + Math.round(fila.y) + ' / barra en ' + Math.round(barraR.y) + ')');
    const cortados = await x.p.evaluate(() => [...document.querySelector('#exList .ex.enf-actual .set').querySelectorAll('input')].filter(i => {
      const s = getComputedStyle(i), c = document.createElement('canvas').getContext('2d'); c.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily;
      return c.measureText(i.value || i.placeholder).width > i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 0.5;
    }).map(i => i.placeholder));
    assert(!cortados.length, w + ' px: texto cortado en ' + cortados.join(', '));
    // el texto de cada botón de registro rápido cabe con aire a los lados
    const justos = await x.p.evaluate(() => [...document.querySelectorAll('#enfRapido .btn')].filter(b => { const r = document.createRange(); r.selectNodeContents(b); return b.clientWidth - r.getBoundingClientRect().width < 10; }).map(b => b.textContent));
    assert(!justos.length, w + ' px: botones sin margen: ' + justos.join(', '));
    sinErrores(x); await x.ctx.close();
  }
});
test('E14 cada vista muestra solo lo suyo: ni la franja de cifras de la portada ni un segundo menú en el móvil', async () => {
  const x = await movil();
  for (const h of ['hoy', 'plan', 'biblioteca', 'mas']) { await x.p.evaluate(h => { location.hash = h; }, h); await espera(250); assert(!(await x.p.locator('main > .strip').isVisible()), 'franja en ' + h); }
  assert(!(await x.p.locator('.nav .nav-toggle').first().isVisible()), 'el menú repite la barra inferior'); await x.ctx.close();
});
test('E9 «Más» agrupa lo demás, lleva a la suscripción y permite verlo todo en una página', async () => {
  const x = await movil(); await barra(x.p).getByRole('link', { name: 'Más' }).click(); const mas = x.p.locator('#mas');
  for (const n of ['Cuestionario', 'Herramientas', 'Técnicas y método', 'Ejercicios', 'Calendario', 'Recomendaciones', 'Cuenta y suscripción']) assert(await mas.getByRole('link', { name: n }).count() === 1, 'falta ' + n);
  await mas.getByRole('link', { name: 'Herramientas' }).click(); await espera(200); assert(await x.p.locator('#toolBody').isVisible(), 'herramientas');
  await barra(x.p).getByRole('link', { name: 'Más' }).click(); await mas.getByLabel('Ver todo en una sola página').check(); await espera(200);
  assert((await visibles(x.p)).length >= 6, 'una página: ' + await visibles(x.p));
  await x.p.reload(); await listo(x.p); await espera(300); assert((await visibles(x.p)).length >= 6, 'no persiste'); sinErrores(x); await x.ctx.close();
});
test('E10 cada vista pasa axe (WCAG AA) en móvil, sin desbordar a 320 px, y el foco va al título al navegar', async () => {
  const u = L.nuevoUsuario(); guardar(u, hace(7), [[60, 8, 2]]); const x = await movil(u, 320); const mal = [];
  await x.p.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
  const revisar = async nombre => {
    for (const t of ['dark', 'light']) {
      await x.p.evaluate(t => { document.documentElement.dataset.theme = t; }, t); await espera(350);
      const v = await x.p.evaluate(async () => (await axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa'] })).violations.flatMap(v => v.nodes.slice(0, 2).map(n => v.id + ' ' + n.target.join(' '))));
      mal.push(...v.map(m => `${nombre}/${t} ${m}`));
    }
    const ancho = await x.p.evaluate(() => document.documentElement.scrollWidth); if (ancho > 320) mal.push(nombre + ' ancho ' + ancho);
  };
  for (const h of ['hoy', 'plan', 'progreso', 'biblioteca', 'calendario', 'recomendaciones', 'mas', 'perfil', 'herramientas', 'tecnicas', 'coach']) {
    await x.p.evaluate(h => { location.hash = h; }, h); await espera(350);
    if (h === 'progreso') assert(await x.p.evaluate(() => !!document.activeElement.closest('#progreso')), 'el foco no fue a la vista');
    await revisar(h);
  }
  await x.p.evaluate(() => { location.hash = 'hoy'; }); await espera(200); await x.p.locator('#hoy').getByRole('button', { name: 'Empezar entrenamiento' }).click(); await x.p.getByRole('button', { name: 'Siguiente ejercicio' }).click(); await revisar('enfoque');
  assert(!mal.length, mal.length + ': ' + mal.slice(0, 10).join(' | ')); sinErrores(x); await x.ctx.close();
});
test('E11 la versión estática tiene la misma navegación, biblioteca y modo enfocado', async () => {
  const { chromium } = require('playwright'); global.navegador = global.navegador || await chromium.launch();
  const ctx = await global.navegador.newContext({ viewport: { width: 375, height: 760 }, serviceWorkers: 'block' }); const p = await ctx.newPage(); const errores = []; p.on('pageerror', e => errores.push(e.message));
  await p.goto('file://' + ROOT + '/vercel-site/index.html'); await espera(600);
  assert(await barra(p).getByRole('link').count() === 5 && await p.locator('#hoy').isVisible(), 'inicio');
  await p.locator('#hoy').getByRole('button', { name: 'Empezar entrenamiento' }).click(); await p.getByRole('button', { name: 'Siguiente ejercicio' }).click();
  await p.getByRole('button', { name: 'Serie hecha' }).click(); await p.getByRole('button', { name: 'Salir del modo enfocado' }).click();
  await p.evaluate(() => { location.hash = 'biblioteca'; }); await espera(300); assert(await p.locator('#bibLista li').count() > 10, 'biblioteca');
  assert(!errores.length, errores.join()); await ctx.close();
});
