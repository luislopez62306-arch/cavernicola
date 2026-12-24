<?php
// Cifrado de las fotografías guardadas:
//   php bin/fotos.php estado                  → cuántas hay cifradas, con qué clave y si falta algún archivo (no imprime claves)
//   php bin/fotos.php cifrar                  → cifra las que aún no lo están (la copia diaria también lo hace). Se puede repetir
//   php bin/fotos.php rotar                   → clave nueva y vuelve a cifrar todas con ella (la anterior se conserva)
//   php bin/fotos.php retirar                 → una hora o más después de rotar: quita del archivo las claves que ya no usa ninguna foto
//   php bin/fotos.php perdida --confirmo      → la clave se perdió para siempre: crea otra. Después: php bin/restore.php COPIA --solo-fotos
//   php bin/fotos.php descifrar --confirmo    → solo para volver a la fase 7, que no sabe leer fotos cifradas
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/fotos.php';

$orden = $argv[1] ?? 'estado'; $confirmo = in_array('--confirmo', $argv, true); $archivo = clave_archivo_fotos(); $pdo = db();
$mal = function (string $m): never { fwrite(STDERR, $m . "\n"); exit(1); };
$pendientes = function () use ($pdo): int {
    [$si, $no] = fotos_cifrar_pendientes($pdo);
    echo "Cifradas ahora: $si." . ($no ? " Con problemas: $no (dañadas o cifradas con una clave que falta; no se han tocado)." : '') . "\n";
    return $no;
};
try {
    switch ($orden) {
        case 'estado':
            $e = fotos_estado($pdo); $k = array_keys(claves_leer($archivo));
            echo "Archivo de claves: $archivo" . ($k ? '' : ' (aún no existe o no tiene claves)') . "\n";
            foreach ($k as $i => $id) echo "  $id" . ($i === 0 ? '  (activa)' : '') . '  fotos: ' . ($e['claves'][$id] ?? 0) . "\n";
            $falta = array_diff_key($e['claves'], array_flip($k));
            foreach ($falta as $id => $n) echo "  FALTA la clave " . preg_replace('/[^0-9a-f]/', '?', (string)$id) . ": $n fotos no se pueden abrir\n";
            echo "Fotografías: {$e['total']}. Sin cifrar: {$e['sin_cifrar']}. Sin archivo: {$e['sin_archivo']}.\n";
            exit($falta ? 1 : 0);
        case 'cifrar': exit($pendientes() ? 1 : 0);
        case 'rotar':
            if (sistema_leer('clave_fotos') && !claves_leer($archivo)) $mal('Falta la clave actual: recupérala primero (o usa «perdida --confirmo»).');
            $id = clave_nueva($archivo, 'fotos_key_file'); sistema_guardar('clave_fotos', $id); log_evento('clave_fotos_rotada', ['id' => $id]);
            echo "Clave nueva (id $id) en $archivo.\n"; $no = $pendientes();
            echo "La clave anterior se conserva por si alguna subida estaba a medias. Dentro de una hora o más: php bin/fotos.php retirar\n";
            exit($no ? 1 : 0);
        case 'retirar':
            if (strtotime((string)(sistema_leer('clave_fotos')['actualizado'] ?? 'now')) > time() - 3600) $mal('Espera al menos una hora desde el último cambio de clave.');
            if ($pendientes()) $mal('No se retira ninguna clave mientras haya fotos con problemas.');
            $todas = array_map('strval', array_keys(claves_leer($archivo))); $sobran = array_values(array_diff($todas, array_map('strval', array_keys(fotos_estado($pdo)['claves'])), array_slice($todas, 0, 1)));
            if ($sobran) { claves_retirar($archivo, $sobran); log_evento('clave_fotos_retirada', ['ids' => $sobran]); }
            echo 'Claves retiradas: ' . count($sobran) . ".\n"; exit;
        case 'perdida':
            if (!$confirmo) $mal('Las fotos cifradas con la clave perdida solo volverán desde una copia de seguridad. Si es lo que quieres, repite añadiendo --confirmo.');
            if (claves_leer($archivo)) $mal("El archivo $archivo sí tiene una clave: no hace falta. Usa «rotar» si quieres cambiarla.");
            if (is_file($archivo) && !rename($archivo, $archivo . '.ilegible-' . date('Ymd-His'))) $mal("No se pudo apartar $archivo.");
            $id = clave_nueva($archivo, 'fotos_key_file'); sistema_guardar('clave_fotos', $id); alerta_resolver('clave_fotos_falta'); log_evento('clave_fotos_perdida', ['nueva' => $id]);
            echo "Clave nueva (id $id). Ahora recupera las fotos: php bin/restore.php COPIA.json.gz.enc --solo-fotos\n";
            exit;
        case 'descifrar':
            if (!$confirmo) $mal('Dejaría las fotos sin cifrar en el disco. Solo hace falta para volver a la fase 7. Si es lo que quieres, añade --confirmo.');
            $si = 0; $no = 0;
            foreach (fotos_todas($pdo) as [$uid, $id, $r]) {
                $b = is_file($r) ? (string)file_get_contents($r) : ''; if (!foto_cifrada($b)) continue;
                try { $j = foto_abrir($uid, $id, $b); } catch (ClaveFalta $e) { $j = null; }
                if ($j !== null && foto_escribir($r, $j)) $si++; else $no++;
            }
            log_evento('fotos_descifradas', ['n' => $si]);
            echo "Descifradas: $si. Con problemas: $no. Con esta versión, la próxima copia las volverá a cifrar.\n";
            exit($no ? 1 : 0);
    }
} catch (RuntimeException $e) { $mal('No se pudo completar: ' . $e->getMessage()); }
$mal('Uso: php bin/fotos.php estado|cifrar|rotar|retirar|perdida|descifrar');
