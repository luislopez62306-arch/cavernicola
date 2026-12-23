<?php
// Actualiza la base de datos sin perder datos: php bin/migrar.php   (se puede ejecutar varias veces)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$c = require __DIR__ . '/../config.php';
$pdo = new PDO($c['db_dsn'], $c['db_user'] ?? null, $c['db_pass'] ?? null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';

$existe = function (string $sql) use ($pdo): bool { try { $pdo->query($sql); return true; } catch (PDOException $e) { return false; } };
$hecho = [];
foreach ([
    'stripe_customer' => 'VARCHAR(40) NULL', 'stripe_sub' => 'VARCHAR(40) NULL', 'stripe_estado' => 'VARCHAR(20) NULL',
    'stripe_ts' => 'INTEGER NOT NULL DEFAULT 0', 'gen' => 'INTEGER NOT NULL DEFAULT 0',
    // fase 1B
    'email_estado' => "VARCHAR(12) NOT NULL DEFAULT 'previo'", 'verificado_en' => 'DATETIME NULL',
    'pro_bloqueo' => 'VARCHAR(12) NULL', 'pro_bloqueo_ts' => 'INTEGER NOT NULL DEFAULT 0', 'ultimo_pago_ts' => 'INTEGER NOT NULL DEFAULT 0',
    'checkout_id' => 'VARCHAR(120) NULL', 'checkout_url' => 'TEXT NULL', 'checkout_expira' => 'INTEGER NOT NULL DEFAULT 0', 'checkout_n' => 'INTEGER NOT NULL DEFAULT 0',
    // fase 5
    'stripe_cancela' => 'INTEGER NOT NULL DEFAULT 0', 'pago_fallido_ts' => 'INTEGER NOT NULL DEFAULT 0',
] as $col => $tipo) {
    if (!$existe("SELECT $col FROM usuarios LIMIT 1")) { $pdo->exec("ALTER TABLE usuarios ADD COLUMN $col $tipo"); $hecho[] = "usuarios.$col"; }
}
$id = $mysql ? 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
$int = $mysql ? 'INT UNSIGNED' : 'INTEGER';
$texto = $mysql ? 'MEDIUMTEXT' : 'TEXT';
$fin = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
foreach ([
    'progreso_historial' => "id $id, usuario_id $int NOT NULL, gen $int NOT NULL, motivo VARCHAR(20) NOT NULL, datos $texto NOT NULL, creado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'intentos' => "clave CHAR(64) NOT NULL PRIMARY KEY, n $int NOT NULL, expira $int NOT NULL",
    'stripe_eventos' => "id VARCHAR(190) NOT NULL PRIMARY KEY, tipo VARCHAR(60) NOT NULL, creado $int NOT NULL, recibido DATETIME NOT NULL",
    'consentimientos' => "id $id, usuario_id $int NOT NULL, tipo VARCHAR(20) NOT NULL, version VARCHAR(10) NOT NULL, otorgado $int NOT NULL, creado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'verif_tokens' => "id $id, usuario_id $int NOT NULL, token_hash CHAR(64) NOT NULL, expira DATETIME NOT NULL, usado $int NOT NULL DEFAULT 0, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'alertas' => "id $id, codigo VARCHAR(40) NOT NULL, clave VARCHAR(80) NOT NULL DEFAULT '', detalle VARCHAR(400) NOT NULL, veces $int NOT NULL DEFAULT 1, primera DATETIME NOT NULL, ultima DATETIME NOT NULL, avisada $int NOT NULL DEFAULT 0, resuelta DATETIME NULL, UNIQUE (codigo, clave)",
    'sistema' => "clave VARCHAR(40) NOT NULL PRIMARY KEY, valor VARCHAR(190) NOT NULL, actualizado DATETIME NOT NULL",
    'stripe_disputas' => "id VARCHAR(80) NOT NULL PRIMARY KEY, usuario_id $int NOT NULL, estado VARCHAR(30) NOT NULL, creado $int NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'entrenos' => "usuario_id $int NOT NULL, clave VARCHAR(80) NOT NULL, datos TEXT NOT NULL, actualizado DATETIME NOT NULL, PRIMARY KEY (usuario_id, clave), FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'ia_consumo' => "id $id, usuario_id $int NOT NULL, clave VARCHAR(80) NOT NULL, tipo VARCHAR(12) NOT NULL, huella CHAR(64) NOT NULL, estado VARCHAR(10) NOT NULL, modelo VARCHAR(60) NOT NULL DEFAULT '', tokens_entrada $int NOT NULL DEFAULT 0, tokens_salida $int NOT NULL DEFAULT 0, tokens_reservados $int NOT NULL DEFAULT 0, error VARCHAR(40) NOT NULL DEFAULT '', respuesta $texto NULL, creado $int NOT NULL, expira $int NOT NULL DEFAULT 0, certeza VARCHAR(12) NOT NULL DEFAULT '', coste BIGINT NULL, coste_reservado BIGINT NULL, UNIQUE (usuario_id, clave), FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'mediciones' => "usuario_id $int NOT NULL, fecha CHAR(10) NOT NULL, datos VARCHAR(200) NOT NULL, actualizado DATETIME NOT NULL, PRIMARY KEY (usuario_id, fecha), FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'coach_mensajes' => "id $id, usuario_id $int NOT NULL, clave VARCHAR(80) NOT NULL, rol VARCHAR(8) NOT NULL, texto TEXT NOT NULL, fuente VARCHAR(6) NOT NULL DEFAULT '', datos $texto NULL, creado DATETIME NOT NULL, UNIQUE (usuario_id, clave, rol), FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'coach_memoria' => "id $id, usuario_id $int NOT NULL, texto VARCHAR(300) NOT NULL, creado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'coach_propuestas' => "id $id, usuario_id $int NOT NULL, mensaje_id $int NOT NULL, datos TEXT NOT NULL, estado VARCHAR(10) NOT NULL, creado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'coach_perfil' => "usuario_id $int NOT NULL PRIMARY KEY, datos TEXT NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    // fase 5
    'admins' => "usuario_id $int NOT NULL PRIMARY KEY, creado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'admin_auditoria' => "id $id, admin_id $int NULL, accion VARCHAR(40) NOT NULL, objetivo VARCHAR(80) NOT NULL DEFAULT '', detalle VARCHAR(200) NOT NULL DEFAULT '', creado DATETIME NOT NULL",
    'actividad' => "usuario_id $int NOT NULL, dia CHAR(10) NOT NULL, PRIMARY KEY (usuario_id, dia), FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'pagos' => "id VARCHAR(80) NOT NULL PRIMARY KEY, tipo VARCHAR(10) NOT NULL, usuario_id $int NULL, importe BIGINT NOT NULL, moneda VARCHAR(3) NOT NULL, creado $int NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL",
    'cuotas' => "usuario_id $int NOT NULL PRIMARY KEY, ia_dia $int NULL, ia_mes $int NULL, actualizado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'incidencias' => "id $id, titulo VARCHAR(120) NOT NULL, severidad VARCHAR(8) NOT NULL, estado VARCHAR(8) NOT NULL, notas TEXT NOT NULL, creada DATETIME NOT NULL, actualizada DATETIME NOT NULL",
    // fase 7
    'registros' => "usuario_id $int NOT NULL, modulo VARCHAR(8) NOT NULL, clave VARCHAR(60)" . ($mysql ? ' CHARACTER SET ascii COLLATE ascii_bin' : '') . " NOT NULL, datos TEXT NOT NULL, actualizado DATETIME NOT NULL, PRIMARY KEY (usuario_id, modulo, clave), FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'fotos' => "id CHAR(32) NOT NULL PRIMARY KEY, usuario_id $int NOT NULL, fecha CHAR(10) NOT NULL, vista VARCHAR(8) NOT NULL, bytes $int NOT NULL, ancho $int NOT NULL, alto $int NOT NULL, huella CHAR(64) NOT NULL, creado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
    'stripe_duplicadas' => "sub VARCHAR(80) NOT NULL PRIMARY KEY, usuario_id $int NOT NULL, estado VARCHAR(12) NOT NULL, creado DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE",
] as $t => $cols) {
    if (!$existe("SELECT 1 FROM $t LIMIT 1")) { $pdo->exec("CREATE TABLE $t ($cols)$fin"); $hecho[] = $t; }
}
// Fase 4: certeza del consumo de IA y coste en millonésimas de la moneda configurada
if (!$existe('SELECT certeza FROM ia_consumo LIMIT 1')) {
    foreach (['certeza' => "VARCHAR(12) NOT NULL DEFAULT ''", 'coste' => 'BIGINT NULL', 'coste_reservado' => 'BIGINT NULL'] as $col => $tipo) $pdo->exec("ALTER TABLE ia_consumo ADD COLUMN $col $tipo");
    $pdo->exec("UPDATE ia_consumo SET certeza = CASE WHEN estado = 'fallida' THEN 'sin_cobro' WHEN estado = 'caducada' OR error = 'timeout' THEN 'desconocido' WHEN estado = 'reservada' THEN 'estimado' ELSE 'confirmado' END");
    $hecho[] = 'ia_consumo.certeza y coste';
}
// Un Pro que venga de Stripe no puede quedarse sin fecha de fin: 3 días de margen hasta que llegue el evento o la reconciliación.
// Los Pro puestos a mano (sin suscripción) no se tocan.
$s = $pdo->prepare("UPDATE usuarios SET pro_hasta = ? WHERE plan = 'pro' AND pro_hasta IS NULL AND stripe_sub IS NOT NULL AND stripe_sub <> ''");
$s->execute([date('Y-m-d H:i:s', time() + 3 * 86400)]);
if ($s->rowCount()) $hecho[] = 'fecha provisional a ' . $s->rowCount() . ' Pro';
foreach (['idx_usu_customer' => 'usuarios (stripe_customer)', 'idx_usu_sub' => 'usuarios (stripe_sub)', 'idx_hist_usuario' => 'progreso_historial (usuario_id, id)',
    'idx_cons_usuario' => 'consentimientos (usuario_id, tipo, id)', 'idx_verif_hash' => 'verif_tokens (token_hash)', 'idx_ia_creado' => 'ia_consumo (creado)', 'idx_foto_usuario' => 'fotos (usuario_id, fecha)'] as $nombre => $sobre) {
    try { $pdo->exec("CREATE INDEX $nombre ON $sobre"); $hecho[] = $nombre; } catch (PDOException $e) { /* ya existe */ }
}
// Fase 2A: la versión 1B marcaba como borradas rutinas cuyas indicaciones seguían dentro (filas sin la clave "les").
require_once __DIR__ . '/../src/consentimiento.php';
$limpias = 0;
foreach ($pdo->query('SELECT id, origen, parametros, datos FROM rutinas')->fetchAll(PDO::FETCH_ASSOC) as $f) {
    $p = json_decode($f['parametros'], true);
    if (!is_array($p) || array_key_exists('les', $p) || $f['origen'] === 'reserva') continue;
    $antes = json_decode($f['datos'], true) ?: [];
    $d = rutina_sin_salud($antes, $f['origen']);
    if ($d !== $antes) { $pdo->prepare('UPDATE rutinas SET datos = ? WHERE id = ?')->execute([json_encode($d, JSON_UNESCAPED_UNICODE), $f['id']]); $limpias++; }
}
if ($limpias) $hecho[] = "indicaciones de molestia borradas en $limpias rutina(s)";
// Fase 4: las medidas salen del plan a su tabla (la app también lo hace sola para quien no tiene SSH)
require_once __DIR__ . '/../src/seguridad.php';
require_once __DIR__ . '/../src/mediciones.php';
$movidas = 0;
foreach ($pdo->query('SELECT usuario_id, datos FROM progreso WHERE semana = 0')->fetchAll(PDO::FETCH_ASSOC) as $f) {
    $plan = json_decode($f['datos']);
    if (!is_object($plan) || empty($plan->body) || !is_array($plan->body)) continue;
    foreach (json_decode((string)json_encode($plan->body), true) as $x) {
        if (!($m = medicion($x))) continue;
        $pdo->prepare('DELETE FROM mediciones WHERE usuario_id = ? AND fecha = ?')->execute([$f['usuario_id'], $m['d']]);
        $pdo->prepare('INSERT INTO mediciones (usuario_id, fecha, datos, actualizado) VALUES (?, ?, ?, ?)')->execute([$f['usuario_id'], $m['d'], json_encode($m), date('Y-m-d H:i:s')]);
        $movidas++;
    }
    $plan->body = [];
    $pdo->prepare('UPDATE progreso SET datos = ? WHERE usuario_id = ? AND semana = 0')->execute([json_encode($plan, JSON_UNESCAPED_UNICODE), $f['usuario_id']]);
}
if ($movidas) $hecho[] = "$movidas medición(es) movidas a su tabla";
echo $hecho ? 'Migración aplicada: ' . implode(', ', $hecho) . "\n" : "La base ya estaba al día.\n";
