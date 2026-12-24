<?php
// Restaura una copia:  php bin/restore.php archivo.json.gz[.enc] [--reemplazar] [--solo-comprobar] [--solo-fotos] [--fotos carpeta] [--clave /ruta/backup.key]
//  · --solo-fotos no toca la base: repone los archivos de las fotografías que falten o no se puedan abrir.
//  · La base debe tener ya las tablas (schema.sql o bin/migrar.php).
//  · Si la base tiene datos, exige --reemplazar. Todo ocurre en una transacción: o entra entero o no cambia nada.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/copias.php';

$file = $argv[1] ?? '';
$reemplazar = in_array('--reemplazar', $argv, true);
$i = array_search('--clave', $argv, true);
try { $tablas = copia_leer($file, $i !== false ? copia_claves((string)($argv[$i + 1] ?? '')) : null); }
catch (RuntimeException $e) { fwrite(STDERR, $e->getMessage() . "\n"); exit(1); }
$n = implode(', ', array_map(fn($t) => "$t: " . count($tablas[$t] ?? []), COPIA_TABLAS));
if (in_array('--solo-comprobar', $argv, true)) { echo "Copia correcta ($n). No se ha tocado la base.\n"; exit; }

// Las fotografías van aparte, en la carpeta «fotos» junto a la copia (o la que indique --fotos)
$reponer = function (array $filas) use ($argv, $file, $i): string {
    $i2 = array_search('--fotos', $argv, true);
    if ($filas && ($p = fotos_problema())) { fwrite(STDERR, "AVISO: no se repusieron las fotografías: $p. Cuando esté resuelto: php bin/restore.php COPIA --solo-fotos\n"); return '0'; }
    [$si, $no] = copia_fotos_reponer($filas, rtrim($i2 !== false ? (string)($argv[$i2 + 1] ?? '') : dirname($file) . '/fotos', '/'), copia_claves($i !== false ? (string)($argv[$i + 1] ?? '') : copia_archivo_claves()));
    if ($no) fwrite(STDERR, "AVISO: $no fotografías no se pudieron recuperar (sin copia, dañadas o cifradas con otra clave). Sus fichas siguen en la base.\n");
    return (string)$si;
};
$pdo = copia_conexion();
if (in_array('--solo-fotos', $argv, true)) { echo 'Fotografías repuestas: ' . $reponer($pdo->query('SELECT * FROM fotos')->fetchAll()) . ". No se ha tocado la base.\n"; exit; }
if ((int)$pdo->query('SELECT COUNT(*) FROM usuarios')->fetchColumn() > 0 && !$reemplazar) {
    fwrite(STDERR, "La base ya tiene datos. Añade --reemplazar para sustituirlos por los de la copia.\n"); exit(1);
}
$pdo->beginTransaction();
try {
    foreach (array_reverse(array_merge(COPIA_TABLAS, ['reset_tokens', 'verif_tokens'])) as $t) $pdo->exec("DELETE FROM $t");
    foreach (COPIA_TABLAS as $t) {
        foreach ($tablas[$t] ?? [] as $fila) {
            $cols = array_keys($fila);
            foreach ($cols as $c) if (!preg_match('/^[a-z_]+$/', $c)) throw new RuntimeException('Copia no válida: columna inesperada.');
            $pdo->prepare("INSERT INTO $t (" . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')')->execute(array_values($fila));
        }
        $hay = (int)$pdo->query("SELECT COUNT(*) FROM $t")->fetchColumn();
        if ($hay !== count($tablas[$t] ?? [])) throw new RuntimeException("La tabla $t no quedó completa.");
    }
    // Copias anteriores a la fase 1B: un Pro de Stripe no puede quedar sin fecha de fin
    $pdo->prepare("UPDATE usuarios SET pro_hasta = ? WHERE plan = 'pro' AND pro_hasta IS NULL AND stripe_sub IS NOT NULL AND stripe_sub <> ''")
        ->execute([date('Y-m-d H:i:s', time() + 3 * 86400)]);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, 'No se restauró nada: ' . $e->getMessage() . "\n"); exit(1);
}
$si = $reponer($tablas['fotos'] ?? []);
echo "Restaurado ($n; fotografías repuestas: $si).\n";
