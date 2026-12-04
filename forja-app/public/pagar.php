<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/stripe.php';
$u = require_login();
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !stripe_ready()) redirect('cuenta.php');
csrf_check($_POST['csrf'] ?? null);
$base = rtrim((string)cfg('app_url', ''), '/');
try {
    if (($_POST['accion'] ?? '') === 'portal' && !empty($u['stripe_customer'])) {
        $s = stripe_api('POST', 'billing_portal/sessions', ['customer' => $u['stripe_customer'], 'return_url' => $base . '/cuenta.php']);
    } else {
        $s = stripe_api('POST', 'checkout/sessions', ['mode' => 'subscription', 'line_items[0][price]' => cfg('stripe_price'), 'line_items[0][quantity]' => 1,
            'client_reference_id' => $u['id'], 'customer_email' => $u['email'], 'allow_promotion_codes' => 'true',
            'success_url' => $base . '/cuenta.php?pago=ok', 'cancel_url' => $base . '/cuenta.php?pago=cancelado']);
    }
    redirect($s['url']);
} catch (Throwable $e) { error_log('pagar: ' . $e->getMessage()); redirect('cuenta.php?pago=error'); }
