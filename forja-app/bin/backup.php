<?php
// Copia de seguridad de la base de datos: php bin/backup.php [carpeta]
// Pensado para cron de Hostinger (hPanel → Avanzado → Cron jobs), p. ej. cada día:
//   php /home/USUARIO/domains/TUDOMINIO/forja-app/bin/backup.php /home/USUARIO/backups-forja
// Guarda un .json.gz por día y conserva los últimos 14. La carpeta debe quedar FUERA de public_html.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$CONFIG = require __DIR__ . '/../config.php';
$dir = rtrim($argv[1] ?? (__DIR__ . '/../../backups-forja'), '/');
if (!is_dir($dir) && !mkdir($dir, 0700, true)) { fwrite(STDERR, "No se pudo crear $dir\n"); exit(1); }
$pdo = new PDO($CONFIG['db_dsn'], $CONFIG['db_user'] ?? null, $CONFIG['db_pass'] ?? null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$dump = ['fecha' => date('c')];
foreach (['usuarios', 'progreso', 'rutinas', 'reset_tokens'] as $t) $dump[$t] = $pdo->query("SELECT * FROM $t")->fetchAll();
$file = $dir . '/forja-' . date('Y-m-d') . '.json.gz';
file_put_contents($file, gzencode(json_encode($dump, JSON_UNESCAPED_UNICODE)));
chmod($file, 0600);
$old = glob($dir . '/forja-*.json.gz'); sort($old);
foreach (array_slice($old, 0, max(0, count($old) - 14)) as $f) unlink($f);
echo "OK $file (" . filesize($file) . " bytes)\n";
