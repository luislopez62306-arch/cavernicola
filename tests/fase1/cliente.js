// Sincronización en el navegador: dos dispositivos, sin conexión, cierre de pestaña, reinicio de bloque y CSP.
const { chromium } = require('playwright'); const { execFileSync } = require('child_process');
const E = process.env; const B = E.BASE, CFG = E.APP + '/config.php';
const php = a => execFileSync('php', a).toString();
const sql = (q, p = []) => JSON.parse(php([E.ROOT + '/tests/fase1/sql.php', CFG, q, JSON.stringify(p)]));
let fails = 0, total = 0, seq = 0;
const assert = (c, m) => { if (!c) throw new Error(m || 'condición falsa'); };
const espera = ms => new Promise(r => setTimeout(r, ms));
function usuario() {
  const email = `nav${Date.now()}_${++seq}@ejemplo.test`, pw = 'Clave-ficticia-123';
  sql('INSERT INTO usuarios (email, nombre, password_hash, plan, creado) VALUES (?, ?, ?, ?, ?)', [email, 'Navega', JSON.parse(php([E.ROOT + '/tests/fase1/sql.php', CFG, 'hash', pw])), 'free', '2026-01-01 00:00:00']);
  return { email, pw, id: Number(sql('SELECT id FROM usuarios WHERE email = ?', [email])[0].id) };
}
const semana = (u, w) => JSON.parse((sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = ?', [u.id, w])[0] || { datos: '{}' }).datos);
const medidas = u => sql('SELECT fecha FROM mediciones WHERE usuario_id = ?', [u.id]);   // fase 4: tabla propia
const kgs = (u, w = 1) => Object.values(semana(u, w)).map(v => v.kg).filter(Boolean).sort();
let browser; const violaciones = [];
async function dispositivo(u) {
  const ctx = await browser.newContext(); await ctx.addInitScript(() => { try { localStorage.setItem('ui-vista-completa', '1'); } catch (e) {} }); const p = await ctx.newPage(); vigilar(p);
  await p.goto(B + 'entrar.php'); await p.fill('#email', u.email); await p.fill('#password', u.pw);
  await p.click('button[type=submit]'); await p.waitForURL('**/app.php'); await listo(p);
  return { ctx, p };
}
function vigilar(p) {
  p.on('console', m => { if (/Content Security Policy/i.test(m.text())) violaciones.push(m.text().slice(0, 200)); });
  p.on('pageerror', e => violaciones.push('JS: ' + e.message));
}
const listo = p => p.waitForFunction(() => /Guardado en tu cuenta/.test(document.querySelector('#saveState').textContent), null, { timeout: 10000 });
const kg = (p, serie) => p.locator('.set input[aria-label$="kilos"]').nth(serie);   // por etiqueta: cada serie tiene kilos, repeticiones y RIR
const tests = []; const test = (n, f) => tests.push([n, f]);

test('K1 dos dispositivos abiertos a la vez no se pisan', async () => {
  const u = usuario(); const a = await dispositivo(u), b = await dispositivo(u);
  await kg(a.p, 0).fill('61'); await espera(1500); await kg(b.p, 1).fill('62'); await espera(1500);
  assert(kgs(u).join() === '61,62', 'servidor: ' + kgs(u));
  await a.p.reload(); await listo(a.p);
  assert(await kg(a.p, 0).inputValue() === '61' && await kg(a.p, 1).inputValue() === '62', 'el dispositivo A no ve ambas');
});
test('K2 lo anotado sin conexión se envía al volver', async () => {
  const u = usuario(); const a = await dispositivo(u);
  await a.ctx.setOffline(true); await kg(a.p, 0).fill('70'); await espera(1500);
  assert(/Sin conexión/.test(await a.p.textContent('#saveState')), 'sin aviso: ' + await a.p.textContent('#saveState'));
  await a.ctx.setOffline(false); await espera(2500); assert(kgs(u).join() === '70', 'no llegó: ' + kgs(u));
});
test('K3 si falla el guardado y se recarga, no se pierde', async () => {
  const u = usuario(); const a = await dispositivo(u);
  const corta = r => r.request().method() === 'POST' ? r.abort() : r.continue();
  await a.ctx.route('**/api/progreso.php', corta); await kg(a.p, 0).fill('71'); await espera(1200);
  assert(kgs(u).length === 0); await a.ctx.unroute('**/api/progreso.php'); await a.p.reload(); await listo(a.p); await espera(1000);
  assert(await kg(a.p, 0).inputValue() === '71', 'desapareció de la pantalla'); assert(kgs(u).join() === '71', 'no llegó: ' + kgs(u));
});
test('K4 cerrar la pestaña justo después de anotar no lo pierde', async () => {
  const u = usuario(); const a = await dispositivo(u);
  await kg(a.p, 0).fill('72'); await a.p.close({ runBeforeUnload: true }); await espera(800);
  const p2 = await a.ctx.newPage(); vigilar(p2); await p2.goto(B + 'app.php'); await listo(p2); await espera(1200);
  assert(kgs(u).join() === '72', 'no llegó: ' + kgs(u)); assert(await kg(p2, 0).inputValue() === '72');
});
test('K5 si falla la carga inicial, lo anotado se conserva y se combina', async () => {
  const u = usuario(); const a = await dispositivo(u); await kg(a.p, 0).fill('73'); await espera(1500);
  const corta = r => r.abort(); await a.ctx.route('**/api/progreso.php', corta); await a.p.reload(); await espera(1000);
  await kg(a.p, 1).fill('74'); await espera(1000); await a.ctx.unroute('**/api/progreso.php');
  await a.p.reload(); await listo(a.p); await espera(1500);
  assert(kgs(u).join() === '73,74', 'servidor: ' + kgs(u));
});
test('K6 empezar un bloque nuevo: guarda copia y el dispositivo atrasado no revive lo viejo', async () => {
  const u = usuario(); const a = await dispositivo(u); await kg(a.p, 0).fill('90'); await a.p.locator('.set input').nth(1).fill('8'); await a.p.locator('.tick').first().click(); await espera(1500);
  const b = await dispositivo(u);
  await a.p.locator('.wk').nth(5).click();
  await a.p.getByRole('button', { name: /Empezar el bloque/ }).click();
  await a.p.getByRole('button', { name: /Pulsa otra vez/ }).click(); await espera(2000);
  assert(kgs(u).length === 0, 'el registro actual no se vació: ' + kgs(u));
  assert(sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id]).some(f => f.datos.includes('90')), 'sin copia');
  await kg(b.p, 1).fill('91'); await espera(3000);
  assert(!kgs(u).includes('90'), 'revivió el bloque anterior: ' + kgs(u));
  assert(/otro dispositivo|Guardado en tu cuenta/.test(await b.p.textContent('#saveState')), await b.p.textContent('#saveState'));
});
test('K7 mediciones corporales: se guardan y se pueden borrar', async () => {
  const u = usuario(); sql("INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, 'salud', '1', 1, '2026-01-01 00:00:00')", [u.id]); const a = await dispositivo(u);
  await a.p.fill('#bw', '80'); await a.p.getByRole('button', { name: 'Guardar medición' }).click(); await espera(1500);
  assert(medidas(u).length === 1, 'no se guardó: ' + JSON.stringify(medidas(u)));
  await a.p.getByRole('button', { name: 'Borrar la última medición' }).click(); await espera(1500);
  assert(medidas(u).length === 0, 'no se borró');
});
test('K8 ninguna página viola la política de seguridad de contenido ni da errores de JS', async () => {
  const u = usuario(); const a = await dispositivo(u);
  for (const x of ['generador.php', 'cuenta.php', 'index.php', 'privacidad.php', 'terminos.php', 'app.php']) { await a.p.goto(B + x); await espera(500); }
  await a.p.locator('.tick').first().click(); await espera(1800);   // fase 1B: salir con algo sin enviar pide confirmación (L2)
  await a.p.goto(B + 'generador.php'); await a.p.click('text=Generar rutina'); await espera(800);
  await a.p.goto(B + 'cuenta.php'); await a.p.locator('a[href^="salir.php"]').first().evaluate(e => e.click()); await a.p.waitForURL('**/index.php');
  assert(violaciones.length === 0, violaciones.slice(0, 3).join(' | '));
});

test('K9 recargar u abrir otro dispositivo no mueve ni borra series', async () => {
  const u = usuario(); const a = await dispositivo(u);
  await a.p.locator('.day').nth(1).click(); await a.p.locator('.set input').first().fill('33'); await espera(1500);
  const antes = JSON.stringify(semana(u, 1)); assert(antes.includes('33'), 'no se guardó');
  await a.p.reload(); await listo(a.p); await espera(1500); const b = await dispositivo(u); await espera(1500);
  assert(JSON.stringify(semana(u, 1)) === antes, 'antes ' + antes + ' · después ' + JSON.stringify(semana(u, 1)));
});

test('K10 si se pierde la respuesta al empezar un bloque, lo que se anota después se conserva', async () => {
  const u = usuario(); const a = await dispositivo(u); await kg(a.p, 0).fill('80'); await a.p.locator('.set input').nth(1).fill('8'); await a.p.locator('.tick').first().click(); await espera(1500);
  let perdida = false;
  await a.ctx.route('**/api/progreso.php', async r => { if (!perdida && /"reset":true/.test(r.request().postData() || '')) { perdida = true; await r.fetch(); return r.abort(); } return r.continue(); });
  await a.p.locator('.wk').nth(5).click(); await a.p.getByRole('button', { name: /Empezar el bloque/ }).click(); await a.p.getByRole('button', { name: /Pulsa otra vez/ }).click();
  await espera(800); await kg(a.p, 0).fill('85'); await espera(12000);
  assert(perdida, 'no se simuló la pérdida'); assert(kgs(u).join() === '85', 'servidor: ' + kgs(u));
  assert(await kg(a.p, 0).inputValue() === '85', 'desapareció de la pantalla');
});

(async () => {
  browser = await chromium.launch();
  for (const [name, fn] of tests) {
    if (E.SOLO && !name.startsWith(E.SOLO)) continue;
    total++;
    try { try { sql('DELETE FROM intentos'); } catch (e) {} await fn(); console.log('ok   ' + name); }
    catch (e) { fails++; console.log('FAIL ' + name + '  ·  ' + String(e.message).split('\n')[0].slice(0, 160)); }
  }
  console.log(`\n${total - fails}/${total} pruebas de navegador pasan`);
  await browser.close(); process.exit(fails ? 1 : 0);
})();
