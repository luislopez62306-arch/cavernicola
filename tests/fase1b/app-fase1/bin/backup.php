<?php
// Copia de seguridad de la base de datos:  php bin/backup.php [carpeta]
// Pensado para cron de Hostinger (hPanel → Avanzado → Cron jobs), p. ej. cada día:
//   php /home/USUARIO/domains/TUDOMINIO/forja-app/bin/backup.php /home/USUARIO/backups-rir
// Guarda un .json.gz por día, lo vuelve a leer para comprobarlo y conserva los últimos 14.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/copias.php';

$dir = rtrim($argv[1] ?? copia_carpeta_defecto(), '/');
if (!is_dir($dir) && !mkdir($dir, 0700, true)) { fwrite(STDERR, "No se pudo crear $dir\n"); exit(1); }
if (copia_es_publica($dir)) { fwrite(STDERR, "$dir es accesible desde la web. Elige una carpeta fuera de public_html.\n"); exit(1); }
@file_put_contents("$dir/.htaccess", "Require all denied\n");

$pdo = copia_conexion();
$pdo->beginTransaction();   // todas las tablas en el mismo instante
$tablas = [];
foreach (COPIA_TABLAS as $t) $tablas[$t] = $pdo->query("SELECT * FROM $t")->fetchAll();
$pdo->commit();

$json = json_encode(['fecha' => date('c'), 'huella' => copia_huella($tablas)] + $tablas, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
$file = $dir . '/forja-' . date('Y-m-d') . '.json.gz';
$tmp = $file . '.tmp';
if (file_put_contents($tmp, gzencode($json)) === false) { fwrite(STDERR, "No se pudo escribir en $dir\n"); exit(1); }
chmod($tmp, 0600);
copia_leer($tmp);           // si no se puede leer, no sustituye a la copia anterior
rename($tmp, $file);
$old = glob($dir . '/forja-*.json.gz'); sort($old);
foreach (array_slice($old, 0, max(0, count($old) - 14)) as $f) unlink($f);
$n = implode(', ', array_map(fn($t) => "$t: " . count($tablas[$t]), COPIA_TABLAS));
echo "OK $file (" . filesize($file) . " bytes; $n)\n";
