<?php
// Control del coach IA desde la consola:  php bin/ia.php estado | apagar | encender
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('SIN_SESION', true);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/ia_consumo.php';

$orden = $argv[1] ?? 'estado';
if ($orden === 'apagar' || $orden === 'encender') ia_interruptor($orden === 'apagar');
elseif ($orden !== 'estado') { fwrite(STDERR, "Uso: php bin/ia.php estado | apagar | encender\n"); exit(1); }

echo 'Coach IA: ' . (ia_apagada() ? 'apagada' : 'encendida') . (cfg('anthropic_api_key') ? '' : ' (sin clave de API)') . "\n";
foreach (['Hoy' => strtotime('today'), 'Este mes' => strtotime(date('Y-m-01 00:00:00'))] as $n => $desde) {
    $g = ia_gastado(db(), null, $desde);
    echo "$n: {$g['n']} consultas, {$g['tokens']} tokens\n";
}
$s = db()->prepare('SELECT estado, COUNT(*) AS n FROM ia_consumo WHERE creado >= ? GROUP BY estado'); $s->execute([strtotime(date('Y-m-01 00:00:00'))]);
foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $f) echo "  {$f['estado']}: {$f['n']}\n";
