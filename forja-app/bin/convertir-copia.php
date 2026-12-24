<?php
// Prepara una copia para una versión ANTERIOR de la app:  php bin/convertir-copia.php COPIA.json.gz.enc --para 6b [--salida archivo] [--clave /ruta/backup.key]
//  · La fase 6B (y la 4-5) no conoce las tablas de los módulos de la fase 7 y rechaza la copia entera. Esto crea OTRO archivo sin ellas.
//  · El original no se toca: guárdalo, es el único que conserva esos datos. Dice cuántos registros quedan fuera antes de escribir nada.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/copias.php';

$op = function (string $n) use ($argv): ?string { $i = array_search($n, $argv, true); return $i !== false ? (string)($argv[$i + 1] ?? '') : null; };
$file = $argv[1] ?? ''; $para = strtolower((string)$op('--para'));
if (!isset(COPIA_ANTERIORES[$para])) { fwrite(STDERR, "Uso: php bin/convertir-copia.php COPIA --para " . implode('|', array_keys(COPIA_ANTERIORES)) . " [--salida archivo]\n(Las copias de esta versión se restauran en la fase 7 sin convertir.)\n"); exit(1); }
try {
    $tablas = copia_leer($file, $op('--clave') !== null ? copia_claves($op('--clave')) : null);
    $fuera = array_intersect_key($tablas, array_flip(COPIA_ANTERIORES[$para])); $quedan = array_diff_key($tablas, $fuera);
    foreach ($fuera as $t => $f) echo "Queda fuera de la copia convertida: $t (" . count($f) . " registros).\n";
    [$id, $clave] = copia_clave_activa();
    $to = $op('--salida') ?: preg_replace('/\.json\.gz(\.enc)?$/', '', $file) . "-para-$para.json.gz.enc";
    if (is_file($to)) throw new RuntimeException("Ya existe $to. Elige otro nombre con --salida.");
    if (copia_es_publica(dirname($to))) throw new RuntimeException('La salida quedaría accesible desde la web.');
    $gz = gzencode(json_encode(['fecha' => date('c'), 'huella' => copia_huella($quedan)] + $quedan, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
    $previo = umask(0077); $ok = file_put_contents("$to.tmp", copia_cifrar($gz, $id, $clave)); umask($previo);
    if ($ok === false || copia_leer("$to.tmp") != $quedan || !rename("$to.tmp", $to)) throw new RuntimeException("No se pudo escribir $to");
} catch (Throwable $e) { fwrite(STDERR, $e->getMessage() . "\n"); exit(1); }
echo "OK $to\nEl original sigue intacto: consérvalo, es el único que tiene lo que queda fuera.\n";
