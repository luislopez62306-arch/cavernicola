// X. Nadie puede dejar fuera a otra persona fallando su contraseña a propósito.
const L = require('./lib'); const { test, assert, sql, nuevoUsuario, Cliente, limpiarLimites, correos, vaciarCorreo } = L;
const entrar = async (c, email, pw) => (await c.entrar(email, pw)).status;
/** El mismo navegador, ya sin sesión: solo conserva la marca de dispositivo. */
const mismoEquipo = c => { const n = new Cliente(); if (c.jar.rir_disp) n.jar.rir_disp = c.jar.rir_disp; return n; };
const atacar = async (email, n = 25) => { const a = new Cliente(); const csrf = await a.csrf('entrar.php'); let r; for (let i = 0; i < n; i++) r = await a.form('entrar.php', { csrf, email, password: 'mala-' + i }); return r.status; };
const habitual = async () => { limpiarLimites(); const u = nuevoUsuario(); const c = new Cliente(); assert(await entrar(c, u.email, u.pw) === 302); return { u, c }; };

test('X1 con su cuenta bajo ataque, la persona sigue entrando desde su dispositivo', async () => {
  const { u, c } = await habitual(); assert(await atacar(u.email) === 429, 'el ataque no se frena');
  assert(c.jar.rir_disp, 'sin marca de dispositivo'); assert(await entrar(mismoEquipo(c), u.email, u.pw) === 302, 'quedó fuera');
});
test('X2 un dispositivo desconocido sigue frenado y la recuperación por correo lo desbloquea', async () => {
  const { u } = await habitual(); await atacar(u.email); const nuevo = new Cliente();
  assert(await entrar(nuevo, u.email, u.pw) === 429, 'sin freno para desconocidos');
  vaciarCorreo(); await nuevo.form('olvide.php', { csrf: await nuevo.csrf('olvide.php'), email: u.email });
  const t = correos().match(/restablecer\.php\?t=([0-9a-f]{64})/)[1];
  await nuevo.form('restablecer.php', { csrf: await nuevo.csrf('restablecer.php?t=' + t), t, password: 'Otra-clave-456', password2: 'Otra-clave-456' });
  assert(await entrar(mismoEquipo(nuevo), u.email, 'Otra-clave-456') === 302, 'sigue fuera tras recuperar');
});
test('X3 la marca inventada o de otra cuenta no salta el freno', async () => {
  const { u } = await habitual(); const otra = await habitual(); await atacar(u.email);
  assert(await entrar(mismoEquipo(otra.c), u.email, u.pw) === 429, 'sirvió la marca de otra cuenta');
  const falsa = new Cliente(); falsa.jar.rir_disp = 'a'.repeat(32) + '.' + 'b'.repeat(64); assert(await entrar(falsa, u.email, u.pw) === 429, 'sirvió una inventada');
});
test('X4 con la marca también hay límite de intentos', async () => {
  const { u, c } = await habitual(); const e = mismoEquipo(c); const csrf = await e.csrf('entrar.php'); let r;
  for (let i = 0; i < 11; i++) r = await e.form('entrar.php', { csrf, email: u.email, password: 'mala' }); assert(r.status === 429, 'estado ' + r.status);
});
test('X5 cambiar la contraseña anula las marcas anteriores', async () => {
  const { u, c } = await habitual(); const vieja = c.jar.rir_disp;
  const r = await c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion: 'password', actual: u.pw, nueva: 'Clave-cambiada-1', nueva2: 'Clave-cambiada-1' });
  assert(c.jar.rir_disp !== vieja, 'no se renovó: ' + r.status); await atacar(u.email);
  const ladron = new Cliente(); ladron.jar.rir_disp = vieja; assert(await entrar(ladron, u.email, 'Clave-cambiada-1') === 429, 'la marca vieja sigue valiendo');
  assert(await entrar(mismoEquipo(c), u.email, 'Clave-cambiada-1') === 302, 'la nueva no vale');
});
test('X6 pedir muchos enlaces a nombre de otro no invalida el último que recibió', async () => {
  const { u } = await habitual(); vaciarCorreo(); const a = new Cliente(); const csrf = await a.csrf('olvide.php');
  for (let i = 0; i < 8; i++) await a.form('olvide.php', { csrf, email: u.email });
  const ts = (correos().match(/restablecer\.php\?t=[0-9a-f]{64}/g) || []); assert(ts.length === 3, 'enviados: ' + ts.length);
  assert(/name="password2"/.test((await new Cliente().req(ts[2])).text), 'el último enlace no sirve');
});
