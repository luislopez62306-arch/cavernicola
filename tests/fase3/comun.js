// Utilidades propias de la fase 3, encima de las de la 1B. Datos ficticios.
const L = require('../fase1b/lib'); const { fs, sql, CFG, APP, execFileSync } = L;
const E1 = 'press-banca-inclinado';
const fechaN = i => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
const entrada = (f, extra = {}) => Object.assign({ ej: E1, n: 'Press inclinado con barra a 30°', m: 'Pecho superior', f, w: 2, b: 1, d: 1, obj: '6–8', np: 3, dl: 0, c: 0, s: [[60, 8, 2], [60, 7, null]] }, extra);
const clave = (f, d = 1, ej = E1) => `${ej}|${f}|${d}`;
const lote = (desde, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => { const f = fechaN(desde + i); return [clave(f), entrada(f)]; }));
const filas = u => Number(sql('SELECT COUNT(*) AS n FROM entrenos WHERE usuario_id = ?', [u.id])[0].n);
/** Inserta n sesiones de golpe (sin pasar por la API). */
function sembrar(u, n, desde = 0) {
  const mapa = lote(desde, n);
  execFileSync('php', ['-r', `$c = require '${CFG}'; $p = new PDO($c['db_dsn'], $c['db_user'], $c['db_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $m = json_decode(stream_get_contents(STDIN), true); $p->beginTransaction(); $s = $p->prepare('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)');
    foreach ($m as $k => $e) $s->execute([${u.id}, $k, json_encode($e, JSON_UNESCAPED_UNICODE), '2026-01-01 00:00:00']); $p->commit();`], { input: JSON.stringify(mapa), maxBuffer: 1 << 26 });
}
/** Ejecuta fn con claves extra en config.php (php -S corre sin opcache) y lo deja como estaba. */
async function conConfig(extra, fn) {
  const orig = fs.readFileSync(CFG, 'utf8');
  fs.writeFileSync(CFG, orig.replace('<?php return [', '<?php return [' + Object.entries(extra).map(([k, v]) => `'${k}'=>${JSON.stringify(v)},`).join('')));
  try { return await fn(); } finally { fs.writeFileSync(CFG, orig); }
}
const sinErrores = a => L.assert(!a.errores.length, a.errores.join(' · '));
module.exports = Object.assign({}, L, { E1, fechaN, entrada, clave, lote, filas, sembrar, conConfig, sinErrores });
