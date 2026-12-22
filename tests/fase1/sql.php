<?php
// Utilidad de pruebas: php sql.php config.php "SQL" '[params]'  → imprime filas en JSON
$c = require $argv[1];
$p = new PDO($c['db_dsn'], $c['db_user'] ?: null, $c['db_pass'] ?: null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
if ($argv[2] === 'hash') { echo json_encode(password_hash($argv[3], PASSWORD_DEFAULT)); exit; }
$s = $p->prepare($argv[2]);
$s->execute(json_decode($argv[3] ?? '[]', true) ?: []);
echo json_encode($s->columnCount() ? $s->fetchAll() : []);
