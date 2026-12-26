<?php
// Control del coach IA desde la consola:  php bin/ia.php estado | apagar | encender
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('SIN_SESION', true);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/ia_consumo.php';

$orden = $argv[1] ?? 'estado';
$uso = "Uso: php bin/ia.php estado | apagar | encender | desconocidos | conciliar <id> <tokens_entrada> <tokens_salida>\n";
if ($orden === 'apagar' || $orden === 'encender') ia_interruptor($orden === 'apagar');
elseif ($orden === 'desconocidos') {
    ia_caducar(db(), time());
    foreach (ia_desconocidos() as $f) echo '#' . $f['id'] . ' · ' . date('Y-m-d H:i', (int)$f['creado']) . ' · ' . $f['tipo'] . ' · ' . $f['modelo'] . ' · se cuenta ' . ia_dinero($f['coste']) . "\n";
    exit(0);
} elseif ($orden === 'conciliar') {
    [$id, $e, $s] = [$argv[2] ?? '', $argv[3] ?? '', $argv[4] ?? ''];
    if (!ctype_digit($id) || !ctype_digit($e) || !ctype_digit($s)) { fwrite(STDERR, $uso); exit(1); }
    if (!ia_conciliar((int)$id, (int)$e, (int)$s)) { fwrite(STDERR, "No hay ninguna consulta desconocida con ese número.\n"); exit(1); }
    echo "Conciliada #$id.\n"; exit(0);
} elseif ($orden !== 'estado') { fwrite(STDERR, $uso); exit(1); }

echo 'Coach IA: ' . (ia_apagada() ? 'apagada' : 'encendida') . (cfg('anthropic_api_key') ? '' : ' (sin clave de API)') . "\n";
foreach (['Hoy' => strtotime('today'), 'Este mes' => strtotime(date('Y-m-01 00:00:00'))] as $n => $desde) {
    $g = ia_gastado(db(), null, $desde);
    echo "$n: {$g['n']} consultas, {$g['tokens']} tokens, " . ia_dinero($g['coste']) . "\n";
}
$s = db()->prepare('SELECT estado, COUNT(*) AS n FROM ia_consumo WHERE creado >= ? GROUP BY estado'); $s->execute([strtotime(date('Y-m-01 00:00:00'))]);
foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $f) echo "  {$f['estado']}: {$f['n']}\n";
