<?php
// Clave de cifrado de las copias:
//   php bin/clave.php estado      → dónde está y qué ids tiene (nunca imprime la clave)
//   php bin/clave.php confirmar   → ya tienes una copia del archivo fuera del servidor
//   php bin/clave.php rotar       → clave nueva para las copias futuras (las antiguas se conservan para leer copias viejas)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/copias.php';

$orden = $argv[1] ?? 'estado';
$archivo = copia_archivo_claves();
$claves = copia_claves($archivo);
if ($orden === 'rotar') {
    $id = copia_clave_nueva($archivo);
    sistema_guardar('clave_copias', $id);
    echo "Clave nueva (id $id) en $archivo. Vuelve a guardar una copia fuera del servidor y ejecuta: php bin/clave.php confirmar\n";
    exit;
}
if (!$claves) { fwrite(STDERR, "No hay clave en $archivo. Se crea con la primera copia: php bin/backup.php\n"); exit(1); }
if ($orden === 'confirmar') {
    $id = (string)array_key_first($claves);
    sistema_guardar('clave_confirmada', $id); sistema_guardar('clave_copias', $id);
    alerta_resolver('clave_sin_confirmar');
    echo "Anotado: tienes copia externa de la clave $id.\n";
    exit;
}
if ($orden !== 'estado') { fwrite(STDERR, "Uso: php bin/clave.php estado|confirmar|rotar\n"); exit(1); }
echo "Archivo: $archivo\n";
foreach (array_keys($claves) as $i => $id) echo "  $id" . ($i === 0 ? '  (activa)' : '') . "\n";
