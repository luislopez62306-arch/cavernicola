// Bloque 5B: incidencias, alertas, salud, configuración sin secretos y copias con las tablas nuevas.
const L = require('./comun'); const { test, assert, sql, nuevoUsuario, cli, APP, fs, path } = L;
const { admin, panel, post, texto } = require('./admin');
const t = (nombre, fn) => test(nombre, async () => { for (const x of ['admins', 'admin_auditoria', 'incidencias', 'alertas', 'intentos']) sql('DELETE FROM ' + x); await fn(); });

t('O1 incidencias: abrir, anotar y cerrar, con auditoría', async () => {
  const a = await admin();
  assert((await post(a.c, { accion: 'incidencia_nueva', titulo: 'Correo no sale <b>', severidad: 'alta', notas: 'desde las 9' })).status === 302, 'crear');
  const i = sql('SELECT * FROM incidencias')[0]; assert(i.estado === 'abierta' && i.severidad === 'alta', JSON.stringify(i));
  let r = (await panel(a.c, 'incidencias')).text; assert(r.includes('Correo no sale &lt;b&gt;') && !r.includes('Correo no sale <b>'), 'escape');
  await post(a.c, { accion: 'incidencia_nota', id: i.id, notas: 'reiniciado el envío' }); await post(a.c, { accion: 'incidencia_cerrar', id: i.id });
  const f = sql('SELECT * FROM incidencias')[0]; assert(f.estado === 'cerrada' && /desde las 9/.test(f.notas) && /reiniciado/.test(f.notas), JSON.stringify(f));
  assert(sql("SELECT * FROM admin_auditoria WHERE accion LIKE 'incidencia%'").length === 3, 'auditoría');
  await post(a.c, { accion: 'incidencia_nueva', titulo: '', severidad: 'catastrófica' }); assert(sql('SELECT * FROM incidencias').length === 1, 'aceptó vacía');
});
t('O2 alertas: se ven las abiertas, se marcan como resueltas y se convierten en incidencia', async () => {
  const a = await admin();
  sql("INSERT INTO alertas (codigo, clave, detalle, veces, primera, ultima) VALUES ('copia_antigua', '', 'La copia tiene 3 días', 2, '2026-01-01 00:00:00', '2026-01-03 00:00:00')");
  const id = sql('SELECT id FROM alertas')[0].id; assert(/copia_antigua/.test((await panel(a.c, 'sistema')).text), 'no aparece');
  await post(a.c, { accion: 'alerta_incidencia', id }); assert(/copia_antigua/.test(sql('SELECT titulo FROM incidencias')[0].titulo), 'no creó incidencia');
  await post(a.c, { accion: 'alerta_resolver', id }); assert(sql('SELECT resuelta FROM alertas')[0].resuelta, 'sigue abierta');
});
t('O3 estado de servicios y configuración: se sabe qué falta sin ver ningún secreto', async () => {
  const a = await admin(); const r = texto((await panel(a.c, 'sistema')).text);
  for (const re of [/Base de datos/i, /Copias de seguridad/i, /Última copia/i, /stripe_secret configurado/, /anthropic_api_key configurado/, /free_monthly_routines 3/]) assert(re.test(r), re + ': ' + r.slice(0, 1200));
  assert(!/sk_test|whsec_|price_ficticio|clave-ficticia|token-ficticio|sqlite:|mysql:/.test(r), 'filtra secretos');
});
t('O4 las copias incluyen administradores, pagos, cuotas, incidencias y actividad, y se restauran', async () => {
  const a = await admin();
  sql("INSERT INTO pagos (id, tipo, usuario_id, importe, moneda, creado) VALUES ('in_copia', 'cobro', ?, 500, 'usd', 1)", [a.u.id]);
  await post(a.c, { accion: 'incidencia_nueva', titulo: 'Para la copia', severidad: 'baja' });
  const dir = path.join(L.TMP, 'copias-o4'); const b = await cli([APP + '/bin/backup.php', dir]); assert(b.code === 0, b.out);
  const file = fs.readdirSync(dir).filter(f => /\.gz/.test(f)).map(f => path.join(dir, f)).pop();
  sql('DELETE FROM pagos'); sql('DELETE FROM incidencias'); sql('DELETE FROM admins');
  const r = await cli([APP + '/bin/restore.php', file, '--reemplazar']); assert(r.code === 0, r.out);
  assert(sql('SELECT * FROM pagos').length === 1 && sql('SELECT * FROM incidencias').length === 1 && sql('SELECT * FROM admins').length === 1, 'no volvieron: ' + r.out);
});
