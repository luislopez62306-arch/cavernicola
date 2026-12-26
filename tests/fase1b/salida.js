// L. Al cerrar sesión no quedan datos personales en el dispositivo (navegador real).
const L = require('./lib'); const { test, assert, sql, nuevoUsuario, abrir, entrarEn, listo, semanaBD, espera, B } = L;
const API = '**/api/progreso.php';
const claves = p => p.evaluate(() => Object.keys(localStorage).filter(k => /^(rir|forja)-/.test(k)).sort());
const salir = async p => { await p.goto(B + 'cuenta.php'); await p.locator('a[href^="salir.php"]').first().evaluate(e => e.click()); };
const fin = p => p.waitForURL('**/index.php', { timeout: 8000 });

test('L1 salir borra lo local de la cuenta y conserva el tema', async () => {
  const u = nuevoUsuario(); const a = await abrir(u);
  await a.p.evaluate(id => { localStorage.setItem('rir-theme', 'light'); localStorage.setItem('rir-descartado-' + id, '[]'); localStorage.setItem('forja-pos', '{"week":2,"day":1}'); localStorage.setItem('forja-v1', '{}'); sessionStorage.setItem('x', '1'); }, u.id);
  a.p.once('dialog', d => d.accept()); await salir(a.p); await fin(a.p);
  assert(JSON.stringify(await claves(a.p)) === '["rir-salio","rir-theme"]', JSON.stringify(await claves(a.p))); assert(await a.p.evaluate(() => sessionStorage.length) === 0);
  assert(!a.errores.length, a.errores.join()); await a.ctx.close();
});
test('L2 con cambios sin enviar pide confirmación; cancelar no sale ni borra', async () => {
  const u = nuevoUsuario(); const a = await abrir(u);
  await a.p.route(API, r => r.request().method() === 'POST' ? r.abort() : r.continue());
  await a.p.fill('#s-1-1-0-0-kg', '61'); await espera(900);
  let mensaje = ''; a.p.once('dialog', d => { mensaje = d.message(); d.dismiss(); });
  await a.p.goto(B + 'cuenta.php'); await a.p.locator('a[href^="salir.php"]').first().evaluate(e => e.click()); await espera(800);
  assert(/sin guardar|sin sincronizar/i.test(mensaje), 'sin aviso: ' + mensaje); assert(a.p.url().includes('cuenta.php'), a.p.url()); assert((await claves(a.p)).includes('rir-pend-' + u.id), 'borró');
  a.p.once('dialog', d => d.accept()); await a.p.locator('a[href^="salir.php"]').first().evaluate(e => e.click()); await fin(a.p);
  assert(!(await claves(a.p)).includes('rir-pend-' + u.id), 'quedó'); await a.ctx.close();
});
test('L3 otra pestaña abierta deja de guardar y va a la pantalla de entrada', async () => {
  const u = nuevoUsuario(); const a = await abrir(u); const p2 = await a.ctx.newPage(); await p2.goto(B + 'app.php'); await listo(p2);
  await salir(a.p); await fin(a.p); await p2.waitForURL('**/entrar.php', { timeout: 8000 });
  assert(!(await claves(p2)).some(k => k.startsWith('rir-pend-')), JSON.stringify(await claves(p2))); await a.ctx.close();
});
test('L4 quien entra después en el mismo navegador no ve nada de la cuenta anterior', async () => {
  const u = nuevoUsuario(), v = nuevoUsuario(); const a = await abrir(u);
  await a.p.fill('#s-1-1-0-0-kg', '73'); await espera(1500); await salir(a.p); await fin(a.p);
  await entrarEn(a.p, v); assert(await a.p.locator('#s-1-1-0-0-kg').inputValue() === '', 've datos ajenos');
  assert(!(await a.p.content()).includes(u.email)); assert(semanaBD(u, 1)['1|0|0'].kg === '73' && !semanaBD(v, 1)['1|0|0']); await a.ctx.close();
});
test('L5 borrar la cuenta también limpia el dispositivo', async () => {
  const u = nuevoUsuario(); const a = await abrir(u); await a.p.locator('.day').nth(1).click(); await espera(300);
  await a.p.goto(B + 'cuenta.php'); await a.p.fill('input[name=confirma]', 'BORRAR'); await a.p.fill('input[name=pw_borrar]', u.pw);
  a.p.once('dialog', d => d.accept()); await a.p.locator('input[name=pw_borrar]').press('Enter'); await fin(a.p);
  assert(JSON.stringify((await claves(a.p)).filter(k => k !== 'rir-theme')) === '["rir-salio"]', JSON.stringify(await claves(a.p))); await a.ctx.close();
});
test('L6 salir no borra lo que otra cuenta dejó sin enviar en este equipo', async () => {
  const u = nuevoUsuario(); const a = await abrir(u); await a.p.evaluate(() => localStorage.setItem('rir-pend-999999', '{"gen":0}'));
  let pregunto = false; a.p.on('dialog', d => { pregunto = true; d.accept(); }); await salir(a.p); await fin(a.p);
  assert((await claves(a.p)).includes('rir-pend-999999'), 'se borró lo de otra persona'); assert(!pregunto, 'preguntó por datos ajenos'); await a.ctx.close();
});
