<?php
// Copia de seguridad CIFRADA de la base de datos:  php bin/backup.php [carpeta] [--sin-cifrar] [--cifrar-antiguas]
// Pensado para cron de Hostinger (hPanel → Avanzado → Cron jobs), p. ej. cada día:
//   php /home/USUARIO/domains/TUDOMINIO/forja-app/bin/backup.php /home/USUARIO/backups-rir
// Guarda un .json.gz.enc por día, lo vuelve a abrir para comprobarlo y conserva los últimos 14.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/copias.php';
require __DIR__ . '/../src/ia_consumo.php';

$args = array_slice($argv, 1);
$opciones = array_values(array_filter($args, fn($a) => str_starts_with($a, '--')));
$resto = array_values(array_diff($args, $opciones));
$cifrar = !in_array('--sin-cifrar', $opciones, true);
$fallar = function (string $msg): never { alerta('copia_fallida', $msg); fwrite(STDERR, $msg . "\n"); exit(1); };

$dir = rtrim($resto[0] ?? copia_carpeta_defecto(), '/');
if (!is_dir($dir) && !mkdir($dir, 0700, true)) $fallar("No se pudo crear $dir");
if (copia_es_publica($dir)) $fallar("$dir es accesible desde la web. Elige una carpeta fuera de public_html.");
@file_put_contents("$dir/.htaccess", "Require all denied\n");

try {
    [$id, $clave] = $cifrar ? copia_clave_activa() : ['', ''];

    $pdo = copia_conexion();
    ia_purgar_respuestas($pdo);   // no entran en la copia respuestas caducadas
    $pdo->beginTransaction();   // todas las tablas en el mismo instante
    $tablas = [];
    foreach (COPIA_TABLAS as $t) $tablas[$t] = $pdo->query("SELECT * FROM $t")->fetchAll();
    $pdo->commit();

    $gz = gzencode(json_encode(['fecha' => date('c'), 'version' => APP_VERSION, 'esquema' => ESQUEMA_VERSION, 'huella' => copia_huella($tablas)] + $tablas, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
    $guardar = function (string $file, string $bytes) use ($cifrar, $id, $clave): void {
        $tmp = $file . '.tmp'; $datos = $cifrar ? copia_cifrar($bytes, $id, $clave) : $bytes;
        try {
            if (@file_put_contents($tmp, $datos) !== strlen($datos)) throw new RuntimeException("No se pudo escribir $file. ¿Queda espacio en el disco?");
            chmod($tmp, 0600);
            copia_leer($tmp);       // si no se puede volver a abrir, no sustituye a nada
            if (!rename($tmp, $file)) throw new RuntimeException("No se pudo guardar $file");
        } catch (Throwable $e) { @unlink($tmp); throw $e; }
    };
    $file = $dir . '/forja-' . date('Y-m-d') . '.json.gz' . ($cifrar ? '.enc' : '');
    $guardar($file, $gz);
    [$fotosNuevas, $fotosFaltan] = copia_fotos($tablas['fotos'], $dir, $id, $clave);
    fotos_huerfanas($pdo, true);
    if ($tablas['fotos'] && fotos_problema() === '') fotos_cifrar_pendientes($pdo, 2000);   // las anteriores a la fase 8

    if ($cifrar && in_array('--cifrar-antiguas', $opciones, true)) {
        foreach (glob($dir . '/forja-*.json.gz') ?: [] as $vieja) {
            copia_leer($vieja);
            if (is_file($vieja . '.enc')) continue;   // no pisar una copia cifrada ya existente
            $guardar($vieja . '.enc', (string)file_get_contents($vieja));
            unlink($vieja);
            echo "Cifrada: $vieja.enc\n";
        }
    }
    $todas = array_merge(glob($dir . '/forja-*.json.gz') ?: [], glob($dir . '/forja-*.json.gz.enc') ?: []);
    sort($todas);
    foreach (array_slice($todas, 0, max(0, count($todas) - 14)) as $f) unlink($f);
} catch (Throwable $e) {
    $fallar('La copia de seguridad falló: ' . $e->getMessage());
}

sistema_guardar('ultima_copia', $cifrar ? 'cifrada' : 'sin cifrar');
if ($fotosFaltan) alerta('fotos_sin_archivo', "$fotosFaltan fotografías tienen ficha pero su archivo falta, está dañado o no se puede abrir (php bin/fotos.php estado)"); else alerta_resolver('fotos_sin_archivo');
alerta_resolver('copia_fallida'); alerta_resolver('copia_antigua');
if ($cifrar) {
    sistema_guardar('clave_copias', $id);
    if ((sistema_leer('clave_confirmada')['valor'] ?? '') !== $id)
        alerta('clave_sin_confirmar', "Guarda fuera del servidor la clave de cifrado (id $id) y ejecuta: php bin/clave.php confirmar. Sin ella las copias no se pueden leer.");
    else alerta_resolver('clave_sin_confirmar');
} else echo "AVISO: copia sin cifrar (contiene datos personales).\n";
$n = implode(', ', array_map(fn($t) => "$t: " . count($tablas[$t]), COPIA_TABLAS));
echo "OK $file (" . filesize($file) . " bytes; $n; fotografías copiadas ahora: $fotosNuevas)\n";
