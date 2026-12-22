<?php
// Estado de pagos de una cuenta y levantar una suspensión a mano (tras revisarlo en Stripe).
//   php bin/pro.php ver correo@ejemplo.com
//   php bin/pro.php desbloquear correo@ejemplo.com
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';

$accion = $argv[1] ?? '';
$email = strtolower(trim((string)($argv[2] ?? '')));
if (!in_array($accion, ['ver', 'desbloquear'], true) || $email === '') { fwrite(STDERR, "Uso: php bin/pro.php ver|desbloquear correo\n"); exit(1); }
$s = db()->prepare('SELECT id, plan, pro_hasta, pro_bloqueo, stripe_customer, stripe_sub, stripe_estado FROM usuarios WHERE email = ?');
$s->execute([$email]);
$u = $s->fetch();
if (!$u) { fwrite(STDERR, "No hay ninguna cuenta con ese correo.\n"); exit(1); }
if ($accion === 'desbloquear') {
    db()->prepare('UPDATE usuarios SET pro_bloqueo = NULL, pro_bloqueo_ts = 0 WHERE id = ?')->execute([$u['id']]);
    log_evento('pro_desbloqueado', ['usuario' => (int)$u['id'], 'antes' => $u['pro_bloqueo']]);
    echo $u['pro_bloqueo'] ? "Suspensión levantada ({$u['pro_bloqueo']}).\n" : "La cuenta no estaba suspendida.\n";
    exit;
}
foreach ($u as $k => $v) echo str_pad($k, 16) . ($v ?? '-') . "\n";
echo str_pad('acceso_pro', 16) . (is_pro($u) ? 'sí' : 'no') . "\n";
