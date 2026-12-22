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
] as $t => $cols) {
    if (!$existe("SELECT 1 FROM $t LIMIT 1")) { $pdo->exec("CREATE TABLE $t ($cols)$fin"); $hecho[] = $t; }
}
foreach (['idx_usu_customer' => 'usuarios (stripe_customer)', 'idx_usu_sub' => 'usuarios (stripe_sub)', 'idx_hist_usuario' => 'progreso_historial (usuario_id, id)'] as $nombre => $sobre) {
    try { $pdo->exec("CREATE INDEX $nombre ON $sobre"); $hecho[] = $nombre; } catch (PDOException $e) { /* ya existe */ }
}
echo $hecho ? 'Migración aplicada: ' . implode(', ', $hecho) . "\n" : "La base ya estaba al día.\n";
