// M. Migración desde la fase 1 y desde la versión original.
const L = require('./lib'); const { fs, path, test, assert, php, cli, sql, APP, TMP, ROOT, execFileSync, E } = L;
function baseVieja(nombre, esquema) {
  const dir = TMP + '/' + nombre; fs.mkdirSync(dir + '/bin', { recursive: true });
  execFileSync('python3', [ROOT + '/tests/make_sqlite.py', dir + '/t.db', esquema]);
  for (const f of ['bin', 'src']) fs.cpSync(APP + '/' + f, dir + '/' + f, { recursive: true });
  fs.writeFileSync(dir + '/config.php', `<?php return ['db_dsn'=>'sqlite:${dir}/t.db','db_user'=>'','db_pass'=>''];`);
  return dir;
}
const q = (dir, s) => sql(s, [], dir + '/config.php');
const sembrar = dir => {
  q(dir, "INSERT INTO usuarios (email,nombre,password_hash,plan,creado) VALUES ('a@ejemplo.test','A','x','free','2026-01-01')");
  q(dir, "INSERT INTO usuarios (email,nombre,password_hash,plan,stripe_customer,stripe_sub,creado) VALUES ('b@ejemplo.test','B','x','pro','cus_b','sub_b','2026-01-01')");
  q(dir, "INSERT INTO usuarios (email,nombre,password_hash,plan,creado) VALUES ('c@ejemplo.test','C (regalo manual)','x','pro','2026-01-01')");
  q(dir, `INSERT INTO progreso (usuario_id,semana,datos,actualizado) VALUES (1,0,'{"body":[{"d":"2026-01-01","kg":70}]}','2026-01-02')`);
};
const comprobar = dir => {
  const u = q(dir, 'SELECT email, email_estado, verificado_en, pro_hasta, pro_bloqueo, checkout_n FROM usuarios ORDER BY id');
  assert(u.every(x => x.email_estado === 'previo' && !x.verificado_en), 'las cuentas antiguas deben quedar como "previo", sin marcarlas verificadas');
  assert(u[1].pro_hasta, 'Pro de Stripe quedó sin fecha de fin'); assert(!u[2].pro_hasta, 'se puso fecha a un Pro manual');
  for (const t of ['consentimientos', 'verif_tokens', 'alertas', 'sistema', 'stripe_disputas', 'stripe_duplicadas']) q(dir, `SELECT COUNT(*) AS n FROM ${t}`);
  assert(q(dir, 'SELECT datos FROM mediciones WHERE usuario_id = 1')[0].datos.includes('2026-01-01'), 'se perdieron datos');   // fase 4: pasan a su tabla
};
test('M1 migrar una base de la fase 1 conserva los datos, es repetible y no inventa verificaciones', async () => {
  const d = baseVieja('m1', ROOT + '/tests/fase1b/schema-fase1.sql'); sembrar(d);
  php([d + '/bin/migrar.php']); const hasta = q(d, 'SELECT pro_hasta FROM usuarios WHERE id = 2')[0].pro_hasta;
  assert(/al día/.test(php([d + '/bin/migrar.php'])), 'no es repetible'); assert(q(d, 'SELECT pro_hasta FROM usuarios WHERE id = 2')[0].pro_hasta === hasta);
  comprobar(d);
});
test('M2 migrar directamente desde la versión original (antes de la fase 1)', async () => {
  const d = baseVieja('m2', ROOT + '/tests/fase1/schema-anterior.sql');
  q(d, "INSERT INTO usuarios (email,nombre,password_hash,plan,creado) VALUES ('a@ejemplo.test','A','x','free','2026-01-01')");
  php([d + '/bin/migrar.php']); assert(q(d, 'SELECT email_estado, gen FROM usuarios')[0].email_estado === 'previo');
});
test('M3 migracion-fase1b.sql hace lo mismo en MariaDB', async () => {
  if (!E.MYSQL_DSN) return 'omitida';
  const db = E.MYSQL_DSN.match(/dbname=([^;]+)/)[1] + '_mig';
  const my = s => execFileSync('mysql', ['-N', db, '-e', s]).toString();
  execFileSync('mysql', ['-e', `DROP DATABASE IF EXISTS ${db}; CREATE DATABASE ${db} CHARACTER SET utf8mb4`]);
  execFileSync('mysql', [db], { input: fs.readFileSync(ROOT + '/tests/fase1b/schema-fase1.sql') });
  my("INSERT INTO usuarios (email,nombre,password_hash,plan,stripe_sub,creado) VALUES ('b@ejemplo.test','B','x','pro','sub_b','2026-01-01')");
  execFileSync('mysql', [db], { input: fs.readFileSync(ROOT + '/forja-app/migracion-fase1b.sql') });
  assert(/previo\s+\d{4}-/.test(my('SELECT email_estado, pro_hasta FROM usuarios')), my('SELECT * FROM usuarios'));
  assert(Number(my("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('consentimientos','verif_tokens','alertas','sistema','stripe_disputas','stripe_duplicadas')")) === 6);
  execFileSync('mysql', ['-e', `DROP DATABASE ${db}`]);
});
