<?php
// Compara cada cuenta con lo que dice Stripe y corrige lo que se haya perdido:
//   php bin/reconciliar.php [--solo-comprobar]      (cron cada 6 horas o, como mínimo, una vez al día)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/stripe.php';

if ((string)cfg('stripe_secret', '') === '') { echo "Stripe no está configurado: nada que reconciliar.\n"; exit; }
$probar = in_array('--solo-comprobar', $argv, true);
$ids = db()->query('SELECT id FROM usuarios WHERE stripe_sub IS NOT NULL OR stripe_customer IS NOT NULL OR checkout_id IS NOT NULL ORDER BY id')->fetchAll(PDO::FETCH_COLUMN);
$foto = function (int $id): string { $u = stripe_fila($id); return "plan={$u['plan']} hasta=" . ($u['pro_hasta'] ?? '-') . " estado=" . ($u['stripe_estado'] ?? '-') . " sub=" . ($u['stripe_sub'] ?? '-'); };
$fallos = 0; $cambios = 0;
foreach ($ids as $id) {
    $id = (int)$id;
    try {
        if ($probar) {
            $subs = stripe_subs_de(stripe_fila($id));
            echo "cuenta $id: " . $foto($id) . " | Stripe: " . (implode(', ', array_map(fn($x) => $x['id'] . '=' . ($x['status'] ?? '?'), $subs)) ?: 'sin suscripciones') . "\n";
            continue;
        }
        $antes = $foto($id);
        stripe_sincronizar_usuario($id);
        if ($foto($id) !== $antes) { $cambios++; echo "cuenta $id: $antes  →  " . $foto($id) . "\n"; }
    } catch (Throwable $e) {
        $fallos++;
        log_evento('error', ['msg' => 'reconciliar: ' . mb_substr($e->getMessage(), 0, 200), 'usuario' => $id]);
    }
    usleep(100000);   // no saturar la API
}
if ($fallos) {
    alerta('reconciliacion_fallida', "No se pudieron comprobar $fallos de " . count($ids) . ' cuentas con Stripe.');
    fwrite(STDERR, "Fallaron $fallos cuentas. No se cambió nada en ellas.\n"); exit(1);
}
if (!$probar) { sistema_guardar('ultima_reconciliacion', (string)count($ids)); alerta_resolver('reconciliacion_fallida'); }
echo 'OK: ' . count($ids) . " cuentas comprobadas, $cambios corregidas.\n";
