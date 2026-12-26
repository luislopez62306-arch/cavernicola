<?php
// Estado del sistema, para un monitor externo. Sin token solo dice ok/fallo (200/503).
// Con la cabecera X-Salud-Token (salud_token de config.php) muestra el detalle.
define('SIN_SESION', true);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/salud.php';

$token = (string)cfg('salud_token', '');
$detalle = strlen($token) >= 24 && hash_equals($token, (string)($_SERVER['HTTP_X_SALUD_TOKEN'] ?? ''));
$c = salud_comprobar(!$detalle);
$mal = (bool)array_filter($c, fn($x) => $x['critico'] && !$x['ok']);
header('Content-Type: application/json'); header('Cache-Control: no-store');
http_response_code($mal ? 503 : 200);
$out = ['estado' => $mal ? 'fallo' : 'ok'];
if ($detalle) {
    $out['comprobaciones'] = array_map(fn($x) => ['ok' => $x['ok'], 'critico' => $x['critico'], 'detalle' => $x['detalle']], $c);
    try { $out['alertas_abiertas'] = db()->query('SELECT codigo, veces, ultima FROM alertas WHERE resuelta IS NULL ORDER BY ultima DESC LIMIT 50')->fetchAll(); }
    catch (Throwable $e) { $out['alertas_abiertas'] = null; }
}
echo json_encode($out, JSON_UNESCAPED_UNICODE);
