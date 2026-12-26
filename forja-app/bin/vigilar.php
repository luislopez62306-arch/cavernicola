<?php
// Revisa el sistema y abre o cierra alertas. Cron cada hora:  php bin/vigilar.php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/salud.php';

$mal = 0;
foreach (salud_comprobar() as $nombre => $x) {
    if ($x['ok']) { alerta_resolver($x['alerta']); continue; }
    $mal++;
    alerta($x['alerta'], "Comprobación '$nombre' con problemas: " . $x['detalle']);
    echo ($x['critico'] ? 'CRÍTICO ' : 'aviso   ') . $nombre . ': ' . $x['detalle'] . "\n";
}
try { db()->prepare('DELETE FROM actividad WHERE dia < ?')->execute([date('Y-m-d', strtotime('-400 days'))]); } catch (Throwable $e) { /* sin la tabla no hay nada que limpiar */ }
try { sistema_guardar('ultima_vigilancia', (string)$mal); } catch (Throwable $e) { /* sin base ya quedó avisado */ }
echo $mal ? "$mal comprobaciones con problemas.\n" : "Todo en orden.\n";
exit($mal ? 1 : 0);
