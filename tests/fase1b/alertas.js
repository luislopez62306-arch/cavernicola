// O. Alertas de errores y estado del sistema.
const L = require('./lib'); const { fs, path, test, assert, sql, cli, nuevoUsuario, Cliente, logueado, correos, vaciarCorreo, fecha, APP, CFG, TMP, B } = L;
const TOKEN = 'token-ficticio-de-salud-1234567890';
const salud = (cab) => new Cliente().req('salud.php', cab ? { headers: { 'X-Salud-Token': cab } } : {});
const abiertas = codigo => sql('SELECT * FROM alertas WHERE codigo = ? AND resuelta IS NULL', [codigo]);
const consola = (s, ...a) => cli([APP + '/bin/' + s, ...a]);
const t = (nombre, fn) => test(nombre, async () => { sql('DELETE FROM alertas'); sql('DELETE FROM sistema WHERE clave <> ?', ['clave_copias']); sql('DELETE FROM stripe_duplicadas'); vaciarCorreo(); await fn(); });
const conConfig = async (extra, fn) => { const antes = fs.readFileSync(CFG, 'utf8'); try { fs.writeFileSync(CFG, antes.replace(/\];\s*$/, ', ' + extra + '];\n')); await fn(); } finally { fs.writeFileSync(CFG, antes); } };

t('O1 un error no controlado crea una alerta y avisa por correo, sin datos personales', async () => {
  fs.writeFileSync(APP + '/public/_falla.php', "<?php require __DIR__ . '/../src/bootstrap.php'; throw new RuntimeException('fallo de persona@ejemplo.test');");
  const r = await new Cliente().req('_falla.php'); assert(r.status === 500 && !r.text.includes('persona@'), r.text);
  const a = abiertas('error_no_controlado'); assert(a.length === 1 && a[0].detalle.includes('_falla.php') && !/persona/.test(a[0].detalle), JSON.stringify(a));
  const m = correos(); assert(m.includes('avisos@ejemplo.test') && m.includes('error_no_controlado') && !m.includes('persona@'), m.slice(0, 400));
});
t('O2 el mismo error repetido es una sola alerta y un solo correo', async () => {
  fs.writeFileSync(APP + '/public/_falla.php', "<?php require __DIR__ . '/../src/bootstrap.php'; throw new RuntimeException('x');");
  for (let i = 0; i < 3; i++) await new Cliente().req('_falla.php');
  const a = abiertas('error_no_controlado'); assert(a.length === 1 && Number(a[0].veces) === 3, JSON.stringify(a)); assert((correos().match(/^Subject:/gm) || []).length === 1, 'correos: ' + (correos().match(/^Subject:/gm) || []).length);
});
t('O3 sin token, el estado solo dice ok y no crea sesión', async () => {
  const r = await salud(); assert(r.status === 200 && r.text.trim() === '{"estado":"ok"}', r.status + ' ' + r.text); assert(r.headers.getSetCookie().length === 0, 'puso cookie');
});
t('O4 con el token correcto se ve el detalle; con uno malo, no', async () => {
  const r = await salud(TOKEN); const j = JSON.parse(r.text); assert(j.comprobaciones && j.comprobaciones.base_de_datos.ok === true && j.comprobaciones.copia.ok === false, r.text);
  assert((await salud('otro-token-cualquiera-largo-000000')).text.trim() === '{"estado":"ok"}', 'detalle con token malo');
  await conConfig("'salud_token'=>''", async () => assert((await salud('')).text.trim() === '{"estado":"ok"}'));
});
t('O5 sin base de datos responde 503 sin revelar nada', async () => {
  await conConfig(`'db_dsn'=>'sqlite:${TMP}/no-existe/x.db'`, async () => { const r = await salud(); assert(r.status === 503 && r.text.trim() === '{"estado":"fallo"}', r.status + ' ' + r.text.slice(0, 300)); });
});
t('O6 la vigilancia avisa de una copia atrasada y la cierra cuando se hace', async () => {
  sql('INSERT INTO sistema (clave, valor, actualizado) VALUES (?, ?, ?)', ['ultima_copia', 'cifrada', fecha(-5 * 86400000)]);
  let r = await consola('vigilar.php'); assert(r.code === 1 && abiertas('copia_antigua').length === 1, r.out);
  await consola('backup.php', TMP + '/o6'); await consola('clave.php', 'confirmar'); await consola('reconciliar.php');
  r = await consola('vigilar.php'); assert(r.code === 0 && abiertas('copia_antigua').length === 0, r.out);
  assert(sql("SELECT * FROM sistema WHERE clave = 'ultima_vigilancia'").length === 1);
});
t('O7 la vigilancia detecta cobros dobles pendientes y reconciliación parada', async () => {
  sql("INSERT INTO stripe_duplicadas (sub, usuario_id, estado, creado) VALUES ('sub_o7', 1, 'revisar', ?)", [fecha()]);
  const r = await consola('vigilar.php'); assert(r.code === 1 && abiertas('salud_duplicadas').length === 1 && abiertas('reconciliacion_atrasada').length === 1, r.out);
});
t('O8 las alertas se listan y se cierran desde la consola', async () => {
  await consola('vigilar.php'); const id = sql('SELECT id FROM alertas WHERE resuelta IS NULL ORDER BY id')[0].id;
  let r = await consola('alertas.php'); assert(r.code === 0 && r.out.includes('#' + id), r.out);
  r = await consola('alertas.php', 'resolver', String(id)); assert(sql('SELECT resuelta FROM alertas WHERE id = ?', [id])[0].resuelta, r.out);
});
t('O9 si el correo falla, la petición y la alerta siguen', async () => {
  const r = await cli(['-d', 'sendmail_path=/bin/false', APP + '/bin/vigilar.php']); assert(r.code === 1 && abiertas('copia_antigua').length === 1, r.out);
});
t('O10 los archivos de consola no se ejecutan desde la web', async () => {
  for (const s of ['vigilar.php', 'alertas.php']) assert((await new Cliente().req('../bin/' + s)).status === 404, s);
});
