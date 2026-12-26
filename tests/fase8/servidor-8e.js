// Fase 8.7: fallos de base de datos, disco, correo, pagos y red. Se provoca el fallo de verdad y se comprueba que no se pierde nada. Datos ficticios.
const U = require('./util'), { test, assert, sql, cli, logueado, Cliente, APP, TMP, permitir, conFotos, sube, gd, bytes, conAjustes, DIR } = U, fs = require('fs'), path = require('path');
const bin = (n, ...a) => cli([`${APP}/bin/${n}.php`, ...a]), alerta = c => sql('SELECT id FROM alertas WHERE codigo = ? AND resuelta IS NULL', [c]).length;
const cuenta = t => +sql(`SELECT COUNT(*) n FROM ${t}`)[0].n;
test('RF1 si la base no responde: 503, sin rutas ni claves a la vista, y al volver sigue todo', async () => {
  const { u, c } = await logueado(), cl = 'archivo-que-no-existe';
  await conAjustes({ db_dsn: `sqlite:/no/${cl}/x.db` }, async () => {
    for (const p of ['app.php', 'cuenta.php', 'api/progreso.php', 'salud.php']) { const r = await c.req(p); assert(r.status === 503, p + ' → ' + r.status); assert(!r.text.includes(cl) && !/PDO|SQLSTATE|\/src\//.test(r.text), p + ': ' + r.text.slice(0, 200)); }
    const j = await c.req('api/progreso.php'); assert(/queda en este dispositivo/.test(JSON.parse(j.text).error)); assert((await bin('vigilar')).code === 1);
  });
  assert((await c.req('app.php')).status === 200, 'la sesión no sobrevivió'); assert(sql('SELECT id FROM usuarios WHERE id = ?', [u.id]).length === 1);
});
test('RF2 disco lleno al subir una foto: se dice, no queda una ficha sin imagen y las demás se ven', async () => {
  const { u, c, ids } = await conFotos(1), antes = cuenta('fotos'), lleno = `${TMP}/lleno`; fs.writeFileSync(lleno, 'x');
  await conAjustes({ fotos_dir: `${lleno}/fotos` }, async () => { const r = await sube(c, gd(320, 300)); assert(r.status >= 500 && r.j && r.j.error && !r.text.includes(lleno), r.status + ' ' + r.text); });
  assert(cuenta('fotos') === antes, 'quedó una ficha huérfana'); assert((await bytes(c, ids[0])).status === 200 && (await sube(c, gd(330, 310))).status === 201);
});
test('RF3 disco lleno durante la copia: falla en voz alta, no deja media copia y la de antes sigue sirviendo', async () => {
  await logueado(); const d = `${TMP}/copias-rf3`; let r = await bin('backup', d); assert(r.code === 0, r.out); const f = fs.readdirSync(d).find(x => x.endsWith('.enc')), bueno = fs.readFileSync(`${d}/${f}`);
  fs.symlinkSync('/dev/full', `${d}/${f}.tmp`); r = await bin('backup', d); assert(r.code === 1 && /espacio/.test(r.out), r.code + r.out); assert(alerta('copia_fallida') === 1, 'sin alerta');
  assert(fs.readFileSync(`${d}/${f}`).equals(bueno) && !fs.existsSync(`${d}/${f}.tmp`)); assert((await bin('restore', `${d}/${f}`, '--solo-comprobar')).code === 0); r = await bin('backup', d); assert(r.code === 0 && alerta('copia_fallida') === 0, r.out);
});
test('RF4 una restauración que falla a mitad no cambia nada', async () => {
  await logueado(); const d = `${TMP}/copias-rf4`; assert((await bin('backup', d)).code === 0); const f = `${d}/${fs.readdirSync(d).find(x => x.endsWith('.enc'))}`, mala = `${d}/mala.json.gz`;
  U.php(['-r', `define('SIN_SESION',1);require '${APP}/src/bootstrap.php';require '${APP}/src/copias.php';$t=copia_leer('${f}');$t['usuarios'][]=$t['usuarios'][0];$t=array_intersect_key($t,array_flip(COPIA_TABLAS));file_put_contents('${mala}',gzencode(json_encode(['version'=>APP_VERSION,'esquema'=>ESQUEMA_VERSION,'huella'=>copia_huella($t)]+$t)));`]);
  const antes = ['usuarios', 'progreso', 'entrenos', 'fotos'].map(cuenta).join(), r = await bin('restore', mala, '--reemplazar'); assert(r.code === 1 && /No se restauró nada/.test(r.out), r.code + ' ' + r.out); assert(['usuarios', 'progreso', 'entrenos', 'fotos'].map(cuenta).join() === antes, 'cambió la base');
});
test('RF5 si el correo no sale, la cuenta se crea igual y se puede pedir otro enlace', async () => {
  await conAjustes({ resend_api_key: 'clave-ficticia', resend_api_base: 'http://127.0.0.1:9' }, async () => {
    const c = new Cliente(), t0 = Date.now(), m = `rf5-${Date.now()}@ejemplo.test`, r = await c.form('registro.php', { csrf: await c.csrf('registro.php'), nombre: 'Prueba', email: m, password: 'Clave-ficticia-123', password2: 'Clave-ficticia-123' });
    assert(r.status < 500 && Date.now() - t0 < 15000, r.status + ' ' + r.text.slice(0, 200)); assert(sql('SELECT id FROM usuarios WHERE email = ?', [m]).length === 1, 'no se creó: ' + r.text.replace(/<[^>]+>/g, ' ').slice(0, 400));
    const k = new Cliente(), o = await k.form('olvide.php', { csrf: await k.csrf('olvide.php'), email: m }); assert(o.status < 500 && !/clave-ficticia|127\.0\.0\.1/.test(o.text));
  });
});
test('RF6 si Stripe no responde, no se cobra ni se da Pro, y se explica', async () => {
  const { u, c } = await logueado(); sql("UPDATE usuarios SET email_estado = 'verificado', verificado_en = '2026-01-01 00:00:00' WHERE id = ?", [u.id]);
  await conAjustes({ stripe_api_base: 'http://127.0.0.1:9/v1/' }, async () => { const r = await c.form('pagar.php', { csrf: await c.csrf('cuenta.php') }); assert(r.status === 302 && /pago=error/.test(r.location), r.status + ' ' + r.location); assert((await c.req('cuenta.php?pago=error')).status === 200); });
  assert(sql('SELECT plan FROM usuarios WHERE id = ?', [u.id])[0].plan === 'gratis' || sql('SELECT plan FROM usuarios WHERE id = ?', [u.id])[0].plan === 'free');
});
test('RF7 migrar dos veces no cambia nada, y requisitos.php revisa sin tocar datos', async () => {
  const antes = cuenta('usuarios'); for (let i = 0; i < 2; i++) { const r = await bin('migrar'); assert(r.code === 0, r.out); } const r = await bin('requisitos'); assert(/BIEN +PHP/.test(r.out) && /sodium/.test(r.out), r.out); assert(cuenta('usuarios') === antes);
});
test('RE1 en un ensayo con una clave real de Stripe los cobros quedan apagados y se avisa', async () => {
  const { u, c } = await logueado(), S = require('../fase1b/stripe-falso'), n = S.log.length; sql("UPDATE usuarios SET email_estado = 'verificado', verificado_en = '2026-01-01 00:00:00' WHERE id = ?", [u.id]);
  await conAjustes({ entorno: 'ensayo', stripe_secret: 'sk_live_ficticia' }, async () => { const r = await c.form('pagar.php', { csrf: await c.csrf('cuenta.php') }); assert(r.status === 302 && r.location === 'cuenta.php', r.location); assert(S.log.length === n, 'llamó a Stripe'); assert(/ensayo tiene una clave de Stripe REAL/.test((await bin('requisitos')).out)); });
  await conAjustes({ entorno: 'ensayo' }, async () => { const r = await c.form('pagar.php', { csrf: await c.csrf('cuenta.php') }); assert(/^http/.test(r.location), 'con clave de prueba debe seguir: ' + r.location); });
});
test('RE2 las dos plantillas de configuración son válidas, sin secretos, y requisitos.php avisa si quedan datos de ejemplo', async () => {
  const lee = f => JSON.parse(U.php(['-r', `echo json_encode(require '${APP}/${f}');`])), a = lee('config.example.php'), b = lee('config.ensayo.example.php'); for (const x of [a, b]) for (const k of ['stripe_secret', 'stripe_webhook_secret', 'anthropic_api_key', 'resend_api_key', 'app_secret', 'salud_token']) assert(x[k] === '', k);
  assert(b.entorno === 'ensayo' && b.registro === 'invitacion' && b.solo_adultos === true && b.ia_limite_dia < a.ia_limite_dia && Object.keys(a).every(k => k in b)); await conAjustes({ app_url: 'https://tudominio.com' }, async () => assert(/FALTA +config.php rellenado/.test((await bin('requisitos')).out)));
});
test('RE3 el correo de soporte sale al pie solo si se configura y no lleva datos de la persona', async () => {
  const { u, c } = await logueado(); assert(!/Avisar de un problema/.test((await c.req('cuenta.php')).text)); await conAjustes({ soporte_correo: 'soporte@ejemplo.test' }, async () => { for (const p of ['cuenta.php', 'app.php', 'planes.php']) { const t = (await c.req(p)).text, m = t.match(/mailto:[^"]+/); assert(m && m[0].startsWith('mailto:soporte@ejemplo.test?subject=') && !m[0].includes(encodeURIComponent(u.email)), p + ' ' + m); } });
  await conAjustes({ soporte_correo: '"><script>' }, async () => assert(!/"><script>/.test((await c.req('cuenta.php')).text)));
});
