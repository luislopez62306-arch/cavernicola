<?php
// Restaura una copia:  php bin/restore.php archivo.json.gz [--reemplazar] [--solo-comprobar]
//  · La base debe tener ya las tablas (schema.sql o bin/migrar.php).
//  · Si la base tiene datos, exige --reemplazar. Todo ocurre en una transacción: o entra entero o no cambia nada.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/copias.php';

$file = $argv[1] ?? '';
$reemplazar = in_array('--reemplazar', $argv, true);
try { $tablas = copia_leer($file); }
catch (RuntimeException $e) { fwrite(STDERR, $e->getMessage() . "\n"); exit(1); }
$n = implode(', ', array_map(fn($t) => "$t: " . count($tablas[$t] ?? []), COPIA_TABLAS));
if (in_array('--solo-comprobar', $argv, true)) { echo "Copia correcta ($n). No se ha tocado la base.\n"; exit; }

$pdo = copia_conexion();
if ((int)$pdo->query('SELECT COUNT(*) FROM usuarios')->fetchColumn() > 0 && !$reemplazar) {
    fwrite(STDERR, "La base ya tiene datos. Añade --reemplazar para sustituirlos por los de la copia.\n"); exit(1);
}
$pdo->beginTransaction();
try {
    foreach (array_reverse(array_merge(COPIA_TABLAS, ['reset_tokens'])) as $t) $pdo->exec("DELETE FROM $t");
    foreach (COPIA_TABLAS as $t) {
        foreach ($tablas[$t] ?? [] as $fila) {
            $cols = array_keys($fila);
            foreach ($cols as $c) if (!preg_match('/^[a-z_]+$/', $c)) throw new RuntimeException('Copia no válida: columna inesperada.');
            $pdo->prepare("INSERT INTO $t (" . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')')->execute(array_values($fila));
        }
        $hay = (int)$pdo->query("SELECT COUNT(*) FROM $t")->fetchColumn();
        if ($hay !== count($tablas[$t] ?? [])) throw new RuntimeException("La tabla $t no quedó completa.");
    }
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, 'No se restauró nada: ' . $e->getMessage() . "\n"); exit(1);
}
echo "Restaurado ($n).\n";
