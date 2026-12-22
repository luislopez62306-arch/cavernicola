// U. Recuperar desde la pantalla lo que no se pudo sincronizar (navegador real).
const L = require('./lib'); const { fs, test, assert, sql, nuevoUsuario, usuarioBD, Cliente, abrir, listo, semanaBD, espera } = L;
const API = '**/api/progreso.php';
const sinRed = p => p.route(API, r => r.request().method() === 'POST' ? r.abort() : r.continue());
const serie = async (p, ex, j, kg, r) => { await p.fill(`#s-1-1-${ex}-${j}-kg`, kg); await p.fill(`#s-1-1-${ex}-${j}-r`, r); };
const reconectar = async p => { await p.unroute(API); await p.evaluate(() => window.dispatchEvent(new Event('online'))); };
/** Otro dispositivo reinicia el registro (nueva generación). */
async function reinicio(u, semanas = {}, plan = {}) {
  const c = new Cliente(); await c.entrar(u.email, u.pw);
  const r = await c.api({ reset: true, gen: Number(usuarioBD(u.id).gen), rid: 'x' + Date.now() + Math.random().toString(36).slice(2), semanas, plan: Object.assign({ custom: null, over: {}, body: [] }, plan) });
  assert(r.status === 200, 'reinicio: ' + r.text);
}
const panel = p => p.locator('#recuperar');
const guardados = (p, u) => p.evaluate(id => JSON.parse(localStorage.getItem('rir-descartado-' + id) || 'null'), u.id);
/** A anota sin conexión, B reinicia y A vuelve a conectar. */
async function conflicto(semanasB = {}) {
  const u = nuevoUsuario(); const a = await abrir(u);
  await sinRed(a.p); await serie(a.p, 0, 0, '61', '9'); await serie(a.p, 0, 1, '62', '8'); await espera(900);
  await reinicio(u, semanasB); await reconectar(a.p); await panel(a.p).waitFor({ timeout: 8000 }); await listo(a.p);
  return { u, a };
}

test('U1 tras un reinicio en otro dispositivo, lo pendiente aparece en pantalla con sus nombres', async () => {
  const { u, a } = await conflicto(); const t = await panel(a.p).textContent();
  const nombre = (await a.p.locator('#s-1-1-0-0-kg').getAttribute('aria-label')).split(', serie')[0];
  assert(t.includes(nombre) && /61/.test(t) && /62/.test(t), t.slice(0, 300)); assert(!semanaBD(u, 1)['1|0|0'], 'se escribió solo, sin preguntar');
  assert(!a.errores.length, a.errores.join()); await a.ctx.close();
});
test('U2 "Añadir a mi registro" lo guarda en la cuenta y el aviso desaparece', async () => {
  const { u, a } = await conflicto(); await a.p.getByRole('button', { name: 'Añadir a mi registro' }).click(); await espera(1800);
  const w = semanaBD(u, 1); assert(w['1|0|0'] && w['1|0|0'].kg === '61' && w['1|0|1'].kg === '62', JSON.stringify(w));
  assert(await a.p.locator('#s-1-1-0-0-kg').inputValue() === '61' && await panel(a.p).isHidden(), 'no se ve o no se cerró');
  assert(!a.errores.length, a.errores.join()); await a.ctx.close();
});
test('U3 añadir nunca pisa una serie que ya tiene datos', async () => {
  const { u, a } = await conflicto({ w1: { '1|0|0': { kg: '80', r: '5', ok: true } } });
  await a.p.getByRole('button', { name: 'Añadir a mi registro' }).click(); await espera(1800);
  const w = semanaBD(u, 1); assert(w['1|0|0'].kg === '80' && w['1|0|1'].kg === '62', JSON.stringify(w));
  const t = await panel(a.p).textContent(); assert(await panel(a.p).isVisible() && /61/.test(t) && !/62 kg/.test(t), 'lo no añadido debe seguir guardado: ' + t.slice(0, 300)); await a.ctx.close();
});
test('U4 si el ejercicio de ese hueco cambió, no se mezcla: solo se puede descargar', async () => {
  const u = nuevoUsuario(); const a = await abrir(u); await sinRed(a.p); await serie(a.p, 0, 0, '61', '9'); await espera(900);
  const nombre = (await a.p.locator('#s-1-1-0-0-kg').getAttribute('aria-label')).split(', serie')[0];
  await reinicio(u, {}, { custom: { nombre: 'Otra', dias: [{ n: 1, t: 'Día', s: '', dur: '', p: false, obj: '', wu: [], k: [], fin: '', fr: '', ex: [['Ejercicio distinto', 'Pecho', 3, '8–10', '2', '2-0-1', '90 s', '', '—', false, '']] }] } });
  await reconectar(a.p); await panel(a.p).waitFor({ timeout: 8000 }); await listo(a.p);
  await a.p.getByRole('button', { name: 'Añadir a mi registro' }).click(); await espera(1500);
  assert(!semanaBD(u, 1)['1|0|0'], 'se asignó a otro ejercicio');
  const [d] = await Promise.all([a.p.waitForEvent('download'), panel(a.p).getByRole('button', { name: 'Descargar' }).click()]);
  const j = fs.readFileSync(await d.path(), 'utf8'); assert(j.includes(nombre) && j.includes('61'), j.slice(0, 300)); assert(!a.errores.length, a.errores.join()); await a.ctx.close();
});
test('U5 un segundo conflicto no borra lo del primero', async () => {
  const { u, a } = await conflicto(); await sinRed(a.p); await serie(a.p, 1, 0, '33', '12'); await espera(900);
  await reinicio(u); await reconectar(a.p); await espera(2500);
  const l = await guardados(a.p, u); assert(Array.isArray(l) && l.length === 2, JSON.stringify(l).slice(0, 300));
  const t = await panel(a.p).textContent(); assert(/61/.test(t) && /33/.test(t), t.slice(0, 300)); await a.ctx.close();
});
test('U6 lo descartado con el formato anterior también se puede descargar', async () => {
  const u = nuevoUsuario(); const a = await abrir(u);
  await a.p.evaluate(id => localStorage.setItem('rir-descartado-' + id, JSON.stringify({ gen: 0, reset: null, w: { 1: { '1|0|0': { kg: '47', r: '10' } } }, over: {}, body: {} })), u.id);
  await a.p.reload(); await listo(a.p); await panel(a.p).waitFor({ timeout: 5000 });
  assert(/47/.test(await panel(a.p).textContent()) && await a.p.getByRole('button', { name: 'Añadir a mi registro' }).count() === 0, 'sin nombres no se puede saber de qué ejercicio es');
  const [d] = await Promise.all([a.p.waitForEvent('download'), panel(a.p).getByRole('button', { name: 'Descargar' }).click()]); assert(fs.readFileSync(await d.path(), 'utf8').includes('47')); await a.ctx.close();
});
test('U7 descartar pide una segunda pulsación', async () => {
  const { u, a } = await conflicto(); await a.p.getByRole('button', { name: 'Descartar' }).click();
  assert(await guardados(a.p, u), 'se borró a la primera');
  await a.p.getByRole('button', { name: /Toca otra vez/ }).click(); assert(!await guardados(a.p, u) && await panel(a.p).isHidden(), 'no se descartó'); await a.ctx.close();
});
test('U8 si el guardado se atasca aparece "Reintentar ahora" y funciona', async () => {
  const u = nuevoUsuario(); const a = await abrir(u);
  await a.p.route(API, r => r.request().method() === 'POST' ? r.fulfill({ status: 500, body: '{}' }) : r.continue());
  await serie(a.p, 0, 0, '55', '10'); const b = a.p.getByRole('button', { name: 'Reintentar ahora' }); await b.waitFor({ timeout: 6000 });
  await a.p.unroute(API); await b.click(); await listo(a.p); assert(semanaBD(u, 1)['1|0|0'].kg === '55'); assert(await b.isHidden(), 'sigue visible'); await a.ctx.close();
});
test('U9 datos de antes de cambiar de bloque: no se mezclan con el bloque nuevo', async () => {
  const u = nuevoUsuario(); const a = await abrir(u); await sinRed(a.p); await serie(a.p, 0, 0, '61', '9'); await espera(900);
  await reinicio(u, {}, { over: { 'bloque': 2 } }); await reconectar(a.p); await panel(a.p).waitFor({ timeout: 8000 }); await listo(a.p);
  assert(await a.p.getByRole('button', { name: 'Añadir a mi registro' }).count() === 0, 'permite mezclar bloques'); assert(/bloque 1/i.test(await panel(a.p).textContent()), await panel(a.p).textContent()); await a.ctx.close();
});
