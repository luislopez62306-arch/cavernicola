<?php
// Endpoint que Stripe llama al cobrar/cancelar. Configura en Stripe → Developers → Webhooks:
//   https://TUDOMINIO/stripe-webhook.php   eventos: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/stripe.php';
$payload = (string)file_get_contents('php://input');
$secret = (string)cfg('stripe_webhook_secret', '');
if ($secret === '' || !stripe_firma_valida($payload, $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '', $secret)) { http_response_code(400); exit('firma inválida'); }
$ev = json_decode($payload, true);
if (!is_array($ev)) { http_response_code(400); exit; }
try { stripe_aplicar_evento($ev); } catch (Throwable $e) { error_log('stripe-webhook: ' . $e->getMessage()); http_response_code(500); exit; }
http_response_code(200); echo 'ok';
