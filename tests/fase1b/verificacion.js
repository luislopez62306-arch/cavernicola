// V. Verificación de correo.
const L = require('./lib'); const { fs, path, test, assert, sql, nuevoUsuario, usuarioBD, Cliente, logueado, correos, vaciarCorreo, limpiarLimites, fecha, CFG, APP } = L;
const stripe = require('./stripe-falso');
const enlace = () => (correos().match(/verificar\.php\?t=([0-9a-f]{64})/g) || []).map(x => x.split('=')[1]);
let n = 0;
async function registrar() {
  vaciarCorreo(); const c = new Cliente(); const email = `alta${Date.now()}_${++n}@ejemplo.test`, pw = 'Clave-ficticia-123';
  const r = await c.form('registro.php', { csrf: await c.csrf('registro.php'), nombre: 'Alta', email, password: pw, password2: pw });
  assert(r.status === 302, 'registro: ' + r.status);
  const u = sql('SELECT * FROM usuarios WHERE email = ?', [email])[0];
  return { c, u: { ...u, id: Number(u.id), pw }, t: enlace()[0] };
}
const estado = id => usuarioBD(id).email_estado;

test('V1 al registrarse queda pendiente y llega un enlace; en la base solo se guarda su huella', async () => {
  const { u, t } = await registrar(); assert(estado(u.id) === 'pendiente', estado(u.id)); assert(t, 'no llegó el enlace');
  const fila = sql('SELECT * FROM verif_tokens WHERE usuario_id = ?', [u.id])[0]; assert(fila && !JSON.stringify(fila).includes(t), 'token en claro');
});
test('V2 sin confirmar se puede entrenar, pero no pagar ni usar el coach IA', async () => {
  const { c, u } = await registrar();
  assert((await c.api({ semana: 1, sets: { '1|0|0': { kg: '40', r: '8', ok: true } } })).status === 200, 'no deja registrar');
  stripe.limpiar(); const r = await c.form('pagar.php', { csrf: await c.csrf('cuenta.php') });
  assert(stripe.log.length === 0 && /verifica/.test(r.location), 'llegó a Stripe: ' + r.location);
  sql("UPDATE usuarios SET plan = 'pro' WHERE id = ?", [u.id]);
  assert(!(await c.req('generador.php')).text.includes('value="ia"'), 'coach IA disponible sin confirmar');
});
test('V3 abrir el enlace sin sesión pide entrar y después lo confirma', async () => {
  const { u, t } = await registrar(); const otro = new Cliente();
  const r = await otro.req('verificar.php?t=' + t); assert(estado(u.id) === 'pendiente' && /entrar\.php/.test(r.text), 'sin sesión no debe confirmar');
  const login = await otro.entrar(u.email, u.pw); assert(login.location === 'verificar.php?t=' + t, 'no volvió al enlace: ' + login.location);
  await otro.req(login.location); assert(estado(u.id) === 'verificado' && usuarioBD(u.id).verificado_en, estado(u.id));
});
test('V4 el enlace de una cuenta no sirve dentro de otra', async () => {
  const { u, t } = await registrar(); const { c } = await logueado();
  await c.req('verificar.php?t=' + t); assert(estado(u.id) === 'pendiente', 'se confirmó desde otra cuenta');
});
test('V5 un enlace caducado o ya usado no vale', async () => {
  const { c, u, t } = await registrar(); sql('UPDATE verif_tokens SET expira = ? WHERE usuario_id = ?', [fecha(-60000), u.id]);
  let r = await c.req('verificar.php?t=' + t); assert(estado(u.id) === 'pendiente' && /no es válido|venció/.test(r.text), 'aceptó uno caducado');
  sql('UPDATE verif_tokens SET expira = ?, usado = 1 WHERE usuario_id = ?', [fecha(3600000), u.id]);
  r = await c.req('verificar.php?t=' + t); assert(estado(u.id) === 'pendiente', 'aceptó uno usado');
});
test('V6 reenviar tiene límite y solo vale el último enlace', async () => {
  const { c, u, t } = await registrar(); limpiarLimites(); vaciarCorreo();
  const csrf = await c.csrf('verificar.php');
  for (let i = 0; i < 6; i++) await c.form('verificar.php', { csrf, accion: 'reenviar' });
  const nuevos = enlace(); assert(nuevos.length === 3, 'enviados: ' + nuevos.length);
  await c.req('verificar.php?t=' + t); assert(estado(u.id) === 'pendiente', 'el primer enlace seguía vivo');
  await c.req('verificar.php?t=' + nuevos[2]); assert(estado(u.id) === 'verificado');
});
test('V7 reenviar exige el token del formulario (CSRF)', async () => {
  const { c } = await registrar(); vaciarCorreo(); const r = await c.form('verificar.php', { accion: 'reenviar' });
  assert(r.status === 400 && enlace().length === 0, 'estado ' + r.status);
});
test('V8 recuperar la contraseña por correo también confirma la cuenta', async () => {
  const { u } = await registrar(); vaciarCorreo(); const c = new Cliente();
  await c.form('olvide.php', { csrf: await c.csrf('olvide.php'), email: u.email });
  const t = correos().match(/restablecer\.php\?t=([0-9a-f]{64})/)[1];
  await c.form('restablecer.php', { csrf: await c.csrf('restablecer.php?t=' + t), t, password: 'Nueva-clave-789', password2: 'Nueva-clave-789' });
  assert(estado(u.id) === 'verificado', estado(u.id));
});
test('V9 el aviso sale solo en cuentas pendientes; las anteriores siguen igual', async () => {
  const a = await registrar(); assert((await a.c.req('app.php')).text.includes('verificar.php'), 'sin aviso');
  const { c } = await logueado({ stripe_customer: 'cus_previo_v9' }); assert(!(await c.req('app.php')).text.includes('verificar.php'), 'aviso en cuenta anterior');
  stripe.limpiar(); await c.form('pagar.php', { csrf: await c.csrf('cuenta.php') });
  assert(stripe.log.some(x => x.method === 'POST' && x.ruta === 'checkout/sessions'), 'cuenta anterior no puede pagar');
});
test('V10 con verificar_correo desactivado nada se restringe', async () => {
  const antes = fs.readFileSync(CFG, 'utf8');
  try {
    fs.writeFileSync(CFG, antes.replace('];', ", 'verificar_correo'=>false];"));
    const { c, u } = await registrar(); sql("UPDATE usuarios SET plan = 'pro' WHERE id = ?", [u.id]);
    assert((await c.req('generador.php')).text.includes('value="ia"'), 'restringido');
  } finally { fs.writeFileSync(CFG, antes); }
});
