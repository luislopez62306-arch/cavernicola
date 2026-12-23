// Fase 7G: comprobador de requisitos del servidor.
const U = require('./util'), { test, assert, APP } = U, cp = require('child_process'), fs = require('fs');
const corre = () => { const r = cp.spawnSync('php', [APP + '/bin/requisitos.php'], { encoding: 'utf8' }); return { c: r.status, t: r.stdout + r.stderr }; };
test('NG1 requisitos.php distingue lo imprescindible de lo que solo hay que revisar y no enseña claves', async () => {
  let r = corre(); assert(r.c === 0 && /BIEN +base de datos/.test(r.t) && /Se puede abrir la app/.test(r.t) && !/Warning|Notice|Fatal/.test(r.t), r.t); const f = APP + '/config.php', a = fs.readFileSync(f, 'utf8');
  try { fs.writeFileSync(f, a.replace(/'db_dsn'\s*=>\s*'[^']*'/, "'db_dsn' => 'mysql:host=127.0.0.1;port=1;dbname=nada'").replace(/'db_pass'\s*=>\s*'[^']*'/, "'db_pass' => 'CLAVE-FICTICIA-9'")); r = corre(); assert(r.c === 1 && /FALTA/.test(r.t) && !r.t.includes('CLAVE-FICTICIA-9'), r.t); } finally { fs.writeFileSync(f, a); }
});
