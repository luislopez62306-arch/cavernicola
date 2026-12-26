// I. Aislamiento de datos entre cuentas.
const L = require('./lib'); const { test, assert, sql, nuevoUsuario, usuarioBD, Cliente, logueado, consentir, semanaBD, fecha, correos, vaciarCorreo, limpiarLimites, B } = L;
const S = require('./stripe-falso');
const marca = u => ({ '1|0|0': { kg: String(100 + u.id % 500), r: '7', ok: true } });
async function par() {
  limpiarLimites(); const a = await logueado(), b = await logueado();
  for (const x of [a, b]) { await x.c.api({ semana: 1, sets: marca(x.u) }); await x.c.form('generador.php', { csrf: await x.c.csrf('generador.php'), modo: 'reglas', dias: '3', les: 'ninguna' }); }
  return [a, b];
}
const rutinaDe = u => Number(sql('SELECT id FROM rutinas WHERE usuario_id = ?', [u.id])[0].id);
const todo = u => JSON.stringify([sql('SELECT semana, datos FROM progreso WHERE usuario_id = ? ORDER BY semana', [u.id]), sql('SELECT datos FROM rutinas WHERE usuario_id = ?', [u.id]), usuarioBD(u.id)]);

test('I1 la API ignora cualquier identificador de usuario que mande el navegador', async () => {
  const [a, b] = await par(); const antes = todo(b.u);
  const g = await a.c.req(`api/progreso.php?uid=${b.u.id}&usuario_id=${b.u.id}`); assert(JSON.parse(g.text).progreso.w1['1|0|0'].kg === marca(a.u)['1|0|0'].kg, g.text.slice(0, 200));
  await a.c.api({ semana: 1, uid: b.u.id, usuario_id: b.u.id, sets: { '1|0|1': { kg: '1', r: '1', ok: true } } });
  assert(todo(b.u) === antes && semanaBD(a.u, 1)['1|0|1'], 'se escribió en otra cuenta');
});
test('I2 la rutina de otra persona no existe para mí', async () => {
  const [a, b] = await par(); const r = await a.c.req('rutina.php?id=' + rutinaDe(b.u)); assert(r.status === 404 && /No encontramos/.test(r.text), 'estado ' + r.status);
  assert((await a.c.req('rutina.php?id=' + rutinaDe(a.u))).status === 200);
});
test('I3 la descarga de datos solo trae lo propio', async () => {
  const [a, b] = await par(); const r = await a.c.form('exportar.php', { csrf: await a.c.csrf('cuenta.php'), id: String(b.u.id), usuario_id: String(b.u.id) });
  assert(r.text.includes(a.u.email) && !r.text.includes(b.u.email) && !r.text.includes(`"kg":"${marca(b.u)['1|0|0'].kg}"`), r.text.slice(0, 300));
});
test('I4 borrar mi cuenta no toca la de nadie más', async () => {
  const [a, b] = await par(); consentir(b.u); const antes = todo(b.u);
  await a.c.form('cuenta.php', { csrf: await a.c.csrf('cuenta.php'), accion: 'borrar', confirma: 'BORRAR', pw_borrar: a.u.pw, id: String(b.u.id) });
  assert(!usuarioBD(a.u.id) && todo(b.u) === antes && sql('SELECT * FROM consentimientos WHERE usuario_id = ?', [b.u.id]).length === 1);
});
test('I5 el enlace de recuperación de una cuenta solo cambia esa contraseña', async () => {
  const [a, b] = await par(); vaciarCorreo(); const c = new Cliente(); await c.form('olvide.php', { csrf: await c.csrf('olvide.php'), email: a.u.email });
  const t = correos().match(/restablecer\.php\?t=([0-9a-f]{64})/)[1];
  await c.form('restablecer.php', { csrf: await c.csrf('restablecer.php?t=' + t), t, password: 'Cambiada-123456', password2: 'Cambiada-123456', usuario_id: String(b.u.id) });
  assert((await new Cliente().entrar(b.u.email, b.u.pw)).status === 302, 'cambió la de B');
});
test('I6 cada cuenta tiene su propia sesión de pago', async () => {
  S.limpiar(); const [a, b] = await par(); const pagar = async x => (await x.c.form('pagar.php', { csrf: await x.c.csrf('cuenta.php') })).location;
  const ua = await pagar(a), ub = await pagar(b); assert(ua !== ub && /checkout/.test(ua) && /checkout/.test(ub), ua + ' ' + ub);
});
test('I7 sin sesión no se llega a ningún dato', async () => {
  const [a] = await par(); const c = new Cliente();
  assert((await c.req('api/progreso.php')).status === 401);
  for (const p of ['app.php', 'cuenta.php', 'generador.php', 'rutina.php?id=' + rutinaDe(a.u), 'exportar.php']) { const r = await c.req(p); assert(r.status === 302 && !r.text.includes(a.u.email), p + ' ' + r.status); }
});
test('I8 el plan Pro de una cuenta no se contagia a otra', async () => {
  const [a, b] = await par(); sql("UPDATE usuarios SET plan = 'pro' WHERE id = ?", [a.u.id]);
  assert((await a.c.req('generador.php')).text.includes('value="ia"') && !(await b.c.req('generador.php')).text.includes('value="ia"'));
});
