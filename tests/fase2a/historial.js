// H. Historial por ejercicio en el servidor, autorización de recuperación, copias y migración.
const L = require('../fase1b/lib'); const { fs, test, assert, php, cli, sql, logueado, consentir, APP, TMP, ROOT, E, execFileSync } = L;
const E1 = 'press-banca-inclinado';
const entrada = (f, kg = 60, extra = {}) => Object.assign({ ej: E1, n: 'Press inclinado con barra a 30°', m: 'Pecho superior', f, w: 2, b: 1, d: 1, obj: '6–8', np: 3, dl: 0, c: 0, s: [[kg, 8, 2], [kg, 7, null]] }, extra);
const clave = (f, d = 1, ej = E1) => `${ej}|${f}|${d}`;
const filas = u => sql('SELECT clave, datos FROM entrenos WHERE usuario_id = ? ORDER BY clave', [u.id]);
const over0 = u => (JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '{}').over || {});
const cuenta = async (c, accion, extra) => c.form('cuenta.php', Object.assign({ csrf: await c.csrf('cuenta.php'), accion }, extra));

test('H1 el historial se guarda, es repetible, se puede quitar un registro y cada quien ve solo lo suyo', async () => {
  const a = await logueado(), b = await logueado();
  const h = { [clave('2026-02-02')]: entrada('2026-02-02'), [clave('2026-02-05')]: entrada('2026-02-05', 62.5) };
  for (let i = 0; i < 2; i++) assert((await a.c.api({ hist: h })).status === 200);
  assert(filas(a.u).length === 2, 'duplicó');
  const l = await a.c.leer(); assert(l.hist[clave('2026-02-05')].s[0][0] === 62.5 && l.hist[clave('2026-02-02')].s[1][2] === null, JSON.stringify(l.hist));
  assert(Object.keys((await b.c.leer()).hist).length === 0, 'otra cuenta ve el historial');
  await b.c.api({ hist: { [clave('2026-02-02')]: null } }); assert(filas(a.u).length === 2, 'otra cuenta lo borró');
  await a.c.api({ hist: { [clave('2026-02-02')]: null } }); assert(filas(a.u).length === 1);
});
test('H2 entradas inválidas o maliciosas no se guardan y no provocan errores', async () => {
  const { u, c } = await logueado();
  const malas = { 'sin-formato': entrada('2026-02-02'), [clave('2026-02-03')]: 'texto', [clave('2026-02-04')]: entrada('2026-02-04', 9999), [clave('2026-02-06')]: entrada('2026-02-06', 60, { s: [[60, 0, 1]] }),
    [clave('2026-02-07')]: entrada('2026-02-07', 60, { ej: 'otro' }), [clave('2026-02-08')]: entrada('2026-02-08', 60, { s: Array(50).fill([60, 8, 1]) }), [clave('2026-02-09', 1, '../x')]: entrada('2026-02-09') };
  const r = await c.api({ hist: malas }); assert(r.status === 200, r.status); 
  const f = filas(u); assert(f.length === 1 && JSON.parse(f[0].datos).s.length === 20, f.map(x => x.clave).join());
  const extra = entrada('2026-02-10', 60, { n: '<img src=x onerror=1>'.repeat(20), secreto: 'x'.repeat(5000), s: [[60, 8, 99]] });
  await c.api({ hist: { [clave('2026-02-10')]: extra } });
  const g = JSON.parse(filas(u).find(x => x.clave === clave('2026-02-10')).datos);
  assert(g.secreto === undefined && g.n.length <= 100 && g.s[0][2] === null, JSON.stringify(g).slice(0, 200));
  assert((await c.api({ hist: 'x' })).status === 422);
});
test('H3 las series conservan RIR, fecha e identificador; lo demás se descarta', async () => {
  const { c } = await logueado();
  await c.api({ semana: 1, sets: { '1|0|0': { kg: '60', r: '8', ok: true, rir: '2', f: '2026-02-02', ej: E1, basura: 1 }, '1|0|1': { kg: '60', r: '8', ok: false, rir: '<b>', f: 'ayer', ej: 'NO VALE' } } });
  const w = (await c.leer()).progreso.w1;
  assert(JSON.stringify(w['1|0|0']) === JSON.stringify({ kg: '60', r: '8', ok: true, rir: '2', f: '2026-02-02', ej: E1 }), JSON.stringify(w['1|0|0']));
  assert(JSON.stringify(w['1|0|1']) === JSON.stringify({ kg: '60', r: '8', ok: false }), JSON.stringify(w['1|0|1']));
});
test('H4 reiniciar no borra el historial y el servidor anota lo que el dispositivo no traía', async () => {
  const { u, c } = await logueado();
  await c.api({ hist: { [clave('2026-02-02')]: entrada('2026-02-02', 55) } });
  await c.api({ semana: 2, sets: { '1|0|0': { kg: '60', r: '8', ok: true, f: '2026-02-09', ej: E1 }, '1|0|1': { kg: '60', r: '7', ok: true, rir: '1', f: '2026-02-09', ej: E1 }, '1|1|0': { kg: '20', r: '8', ok: true } } });
  const d = await c.leer(); assert((await c.api({ reset: true, gen: d.gen, rid: 'reinicio000001', semanas: {}, plan: { custom: null } })).status === 200);
  const l = await c.leer(); assert(Object.keys(l.hist).length === 2, JSON.stringify(Object.keys(l.hist)));
  const n = l.hist[clave('2026-02-09')]; assert(n && n.s.length === 2 && n.s[1][2] === 1 && n.w === 2, JSON.stringify(n));
  assert(l.hist[clave('2026-02-02')].s[0][0] === 55, 'pisó lo que ya había');
});
test('H10 la red de seguridad descarta un peso que no es un número', async () => {
  const { c } = await logueado();
  await c.api({ semana: 2, sets: { '1|0|0': { kg: '4,2,5', r: '8', ok: true, f: '2026-03-09', ej: E1 }, '1|0|1': { kg: '42,5', r: '8', ok: true, f: '2026-03-09', ej: E1 } } });
  const d = await c.leer(); await c.api({ reset: true, gen: d.gen, rid: 'reinicio000010', semanas: {}, plan: { custom: null } });
  const n = (await c.leer()).hist[clave('2026-03-09')]; assert(n && JSON.stringify(n.s) === '[[42.5,8,null]]', JSON.stringify(n));
});
test('H5 copia y restauración incluyen el historial; exportar lo entrega; borrar la cuenta lo elimina', async () => {
  const { u, c } = await logueado(); await c.api({ hist: { [clave('2026-02-02')]: entrada('2026-02-02') } });
  const f = (php([APP + '/bin/backup.php', TMP + '/h5']).match(/OK (\S+\.json\.gz\.enc)/) || [])[1];
  sql('DELETE FROM entrenos'); sql("UPDATE usuarios SET plan = 'free' WHERE plan = 'pro' AND pro_hasta IS NULL AND stripe_sub IS NOT NULL");
  php([APP + '/bin/restore.php', f, '--reemplazar']); assert(filas(u).length === 1, 'no se restauró');
  const c2 = new L.Cliente(); await c2.entrar(u.email, u.pw);
  const x = await c2.form('exportar.php', { csrf: await c2.csrf('cuenta.php') }); assert(JSON.parse(x.text).historial_ejercicios[0].datos.ej === E1, x.text.slice(0, 200));
  await cuenta(c2, 'borrar', { confirma: 'BORRAR', pw_borrar: u.pw }); assert(sql('SELECT COUNT(*) AS n FROM usuarios WHERE id = ?', [u.id])[0].n == 0);
  if (E.MYSQL_DSN) assert(filas(u).length === 0, 'queda historial de una cuenta borrada');   // SQLite de pruebas no aplica claves foráneas
});
test('H6 migrar una base de la fase 1B crea la tabla del historial sin tocar los datos', async () => {
  const d = TMP + '/h6'; fs.mkdirSync(d + '/bin', { recursive: true });
  fs.writeFileSync(d + '/esquema.sql', fs.readFileSync(APP + '/schema.sql', 'utf8').replace(/CREATE TABLE IF NOT EXISTS entrenos[\s\S]*?;\n/, ''));
  execFileSync('python3', [ROOT + '/tests/make_sqlite.py', d + '/t.db', d + '/esquema.sql']);
  for (const x of ['bin', 'src', 'data']) fs.cpSync(APP + '/' + x, d + '/' + x, { recursive: true });
  fs.writeFileSync(d + '/config.php', `<?php return ['db_dsn'=>'sqlite:${d}/t.db','db_user'=>'','db_pass'=>''];`);
  const q = s => sql(s, [], d + '/config.php');
  q("INSERT INTO usuarios (email,nombre,password_hash,plan,creado) VALUES ('a@ejemplo.test','A','x','free','2026-01-01')");
  let sinTabla = false; try { q('SELECT 1 AS n FROM entrenos'); } catch (e) { sinTabla = true; } assert(sinTabla, 'el esquema antiguo ya tenía la tabla');
  assert(/entrenos/.test(php([d + '/bin/migrar.php']))); assert(/al día/.test(php([d + '/bin/migrar.php']))); q('SELECT COUNT(*) AS n FROM entrenos'); assert(q('SELECT email FROM usuarios').length === 1);
});
test('H7 migracion-fase2a.sql hace lo mismo en MariaDB', async () => {
  if (!E.MYSQL_DSN) return 'omitida';
  const db = E.MYSQL_DSN.match(/dbname=([^;]+)/)[1] + '_mig';
  execFileSync('mysql', ['-e', `DROP DATABASE IF EXISTS ${db}; CREATE DATABASE ${db} CHARACTER SET utf8mb4`]);
  execFileSync('mysql', [db], { input: fs.readFileSync(ROOT + '/tests/fase1b/schema-fase1.sql') });
  execFileSync('mysql', [db], { input: fs.readFileSync(ROOT + '/forja-app/migracion-fase1b.sql') });
  for (let i = 0; i < 2; i++) execFileSync('mysql', [db], { input: fs.readFileSync(ROOT + '/forja-app/migracion-fase2a.sql') });
  assert(execFileSync('mysql', ['-N', db, '-e', 'SHOW TABLES']).toString().includes('entrenos'));
});
const respuestas = { 'rec|2026-02-02': { s: 'mal', g: 'algo', c: 'alto' }, ['dolor|' + E1]: '2026-02-02', 'nota|1|1': { t: 'normal' } };
test('H8 sin autorización de recuperación el servidor no guarda ni muestra esas respuestas', async () => {
  const { u, c } = await logueado();
  const r = await c.api({ semana: 0, gen: 0, plan: { over_set: respuestas } }); assert(r.status === 200 && r.json.sin_permiso_recup, JSON.stringify(r.json));
  assert(Object.keys(over0(u)).join() === 'nota|1|1', Object.keys(over0(u)).join());
  await c.api({ reset: true, gen: 0, rid: 'reinicio000002', semanas: {}, plan: { custom: null, over: respuestas } });
  assert(Object.keys(over0(u)).join() === 'nota|1|1', 'entraron con el reinicio');
  await cuenta(c, 'recup_si', { acepto: '1' }); const d = await c.leer(); assert(d.recup === true);
  await c.api({ semana: 0, gen: d.gen, plan: { over_set: respuestas } }); assert((await c.leer()).progreso.w0.over['rec|2026-02-02'].s === 'mal');
  await cuenta(c, 'recup_no'); const e = await c.leer(); assert(e.recup === false && !JSON.stringify(e).includes('rec|'), 'se muestran sin permiso');
  assert(over0(u)['rec|2026-02-02'], 'retirar no debe borrar');
});
test('H9 borrar las respuestas de recuperación (o los datos de salud) las quita también de las copias, sin tocar lo demás', async () => {
  for (const accion of ['recup_borrar', 'salud_borrar']) {
    const { u, c } = await logueado(); await cuenta(c, 'recup_si', { acepto: '1' }); consentir(u);
    await c.api({ semana: 0, gen: 0, plan: { over_set: respuestas } });
    await c.api({ reset: true, gen: 0, rid: 'reinicio' + accion.replace('_', ''), semanas: {}, plan: { custom: null, over: respuestas } });
    const antes = (await c.leer()).gen;
    await cuenta(c, accion, { acepto: '1' });
    const todo = JSON.stringify(sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id])) + JSON.stringify(over0(u));
    assert(!/rec\||dolor\|/.test(todo), accion + ' dejó respuestas'); assert(over0(u)['nota|1|1'], accion + ' borró la nota');
    const d = await c.leer(); assert(d.gen > antes && d.recup_borrada > 0, accion + ': los demás dispositivos no se enteran');
  }
});
