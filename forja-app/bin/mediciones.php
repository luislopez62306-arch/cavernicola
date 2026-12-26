<?php
// Antes de volver a la versión anterior (fase 3), que guardaba las medidas dentro del plan:
//   php bin/mediciones.php a-plan     → copia a cada plan las 150 más recientes (la tabla no se toca)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('SIN_SESION', true);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/progreso.php';
if (($argv[1] ?? '') !== 'a-plan') { fwrite(STDERR, "Uso: php bin/mediciones.php a-plan\n"); exit(1); }
$usuarios = db()->query('SELECT DISTINCT usuario_id FROM mediciones')->fetchAll(PDO::FETCH_COLUMN);
foreach ($usuarios as $uid) db_tx(function (PDO $pdo) use ($uid): void {
    $plan = leer_semana($pdo, (int)$uid, 0) + ['custom' => null];
    $plan['over'] = (object)($plan['over'] ?? []);
    $plan['body'] = array_slice(mediciones_todas($pdo, (int)$uid), -150);
    escribir_semana($pdo, (int)$uid, 0, $plan);
});
echo 'Copiadas al plan las medidas de ' . count($usuarios) . " cuenta(s).\n";
