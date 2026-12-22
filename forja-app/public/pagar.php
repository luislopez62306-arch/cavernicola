<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/stripe.php';
$u = require_login();
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !stripe_ready()) redirect('cuenta.php');
csrf_check($_POST['csrf'] ?? null);
if (limite_sumar('pagar', (string)$u['id'], 600) > 10) redirect('cuenta.php?pago=error');
$base = rtrim((string)cfg('app_url', ''), '/');
if (!preg_match('#^https?://#', $base)) { log_evento('error', ['msg' => 'Falta app_url en config.php: no se puede cobrar']); redirect('cuenta.php?pago=error'); }
try {
    // Quien ya paga (o tiene un cobro pendiente) gestiona en el portal: nunca se crea una segunda suscripción
    $gestionar = post_str('accion') === 'portal' || is_pro($u) || stripe_sub_viva($u);
    if ($gestionar) {
        if (empty($u['stripe_customer'])) redirect('cuenta.php');
        $s = stripe_api('POST', 'billing_portal/sessions', ['customer' => $u['stripe_customer'], 'return_url' => $base . '/cuenta.php']);
    } elseif (!correo_confirmado($u)) {
        redirect('cuenta.php?pago=verifica');
    } else {
        $p = ['mode' => 'subscription', 'line_items[0][price]' => cfg('stripe_price'), 'line_items[0][quantity]' => 1,
            'client_reference_id' => $u['id'], 'allow_promotion_codes' => 'true', 'subscription_data[metadata][uid]' => $u['id'],
            'success_url' => $base . '/cuenta.php?pago=ok', 'cancel_url' => $base . '/cuenta.php?pago=cancelado'];
        if (!empty($u['stripe_customer'])) $p['customer'] = $u['stripe_customer']; else $p['customer_email'] = $u['email'];
        // Doble clic o reenvío dentro de 10 minutos devuelve la misma sesión de pago
        $clave = 'rir-co-' . $u['id'] . '-' . substr(hash('sha256', http_build_query($p)), 0, 16) . '-' . intdiv(time(), 600);
        $s = stripe_api('POST', 'checkout/sessions', $p, ['Idempotency-Key: ' . $clave]);
    }
    redirect((string)$s['url']);
} catch (Throwable $e) {
    log_evento('error', ['msg' => 'pagar: ' . mb_substr($e->getMessage(), 0, 200), 'usuario' => (int)$u['id']]);
    redirect('cuenta.php?pago=error');
}
