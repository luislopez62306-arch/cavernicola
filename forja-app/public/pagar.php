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
    if (post_str('accion') === 'portal' || is_pro($u) || stripe_sub_viva($u)) {
        if (empty($u['stripe_customer'])) redirect('cuenta.php');
        redirect((string)stripe_api('POST', 'billing_portal/sessions', ['customer' => $u['stripe_customer'], 'return_url' => $base . '/cuenta.php'])['url']);
    }
    if ($u['pro_bloqueo'] === 'disputa') redirect('cuenta.php?pago=bloqueado');
    if (!correo_confirmado($u)) redirect('cuenta.php?pago=verifica');
    redirect(stripe_iniciar_checkout(stripe_fila((int)$u['id']), $base));
} catch (Throwable $e) {
    log_evento('error', ['msg' => 'pagar: ' . mb_substr($e->getMessage(), 0, 200), 'usuario' => (int)$u['id']]);
    redirect('cuenta.php?pago=error');
}
