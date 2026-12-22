<?php
// Endpoint que Stripe llama al cobrar/cancelar. Configura en Stripe → Developers → Webhooks:
//   https://TUDOMINIO/stripe-webhook.php
//   eventos: checkout.session.completed, checkout.session.async_payment_succeeded,
//            customer.subscription.created, customer.subscription.updated, customer.subscription.deleted,
//            invoice.paid, charge.refunded, charge.dispute.created, charge.dispute.closed
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/stripe.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); header('Allow: POST'); exit; }
$payload = (string)file_get_contents('php://input', false, null, 0, 1000001);
if (strlen($payload) > 1000000) { http_response_code(413); exit; }
$secret = (string)cfg('stripe_webhook_secret', '');
if ($secret === '' || !stripe_firma_valida($payload, (string)($_SERVER['HTTP_STRIPE_SIGNATURE'] ?? ''), $secret)) {
    log_evento('webhook_firma_invalida', ['ip' => anon(ip_cliente())]);
    if (isset($_SERVER['HTTP_STRIPE_SIGNATURE'])) alerta('webhook_firma', 'Llegó un aviso de Stripe con firma inválida. Revisa stripe_webhook_secret en config.php.');
    http_response_code(400); exit('firma inválida');
}
$ev = json_decode($payload, true);
if (!is_array($ev) || empty($ev['id'])) { http_response_code(400); exit; }
// Si algo falla, el manejador responde 500 y Stripe reintenta (la transacción se deshace entera)
$resultado = stripe_aplicar_evento($ev);
log_evento('stripe_evento', ['id' => mb_substr((string)$ev['id'], 0, 60), 'tipo' => mb_substr((string)($ev['type'] ?? ''), 0, 60), 'resultado' => $resultado]);
http_response_code(200); echo 'ok';
