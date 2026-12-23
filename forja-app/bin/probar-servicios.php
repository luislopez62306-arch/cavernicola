<?php
// Comprueba los servicios externos cuando ya tengas sus credenciales en config.php. Nunca cobra.
//   php bin/probar-servicios.php stripe                      (solo claves de prueba sk_test_)
//   php bin/probar-servicios.php correo tu@correo.com
//   php bin/probar-servicios.php ia --confirmo-coste         (hace UNA llamada de pago al coach IA)
// Sale con 0 = correcto, 1 = fallo, 2 = omitido (faltan credenciales).
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';

$mal = 0;
$paso = function (bool $ok, string $txt) use (&$mal): bool { echo ($ok ? 'OK     ' : 'FALLO  ') . $txt . "\n"; if (!$ok) $mal++; return $ok; };
$omitir = function (string $txt): never { echo "OMITIDO  $txt\n"; exit(2); };
$intentar = function (string $txt, callable $fn) use ($paso) {
    try { return $fn(); } catch (Throwable $e) { $paso(false, $txt . ': ' . mb_substr($e->getMessage(), 0, 200)); return null; }
};

switch ($argv[1] ?? '') {
    case 'stripe':
        require __DIR__ . '/../src/stripe.php';
        $k = (string)cfg('stripe_secret', '');
        if ($k === '') $omitir('No hay stripe_secret en config.php.');
        if (!str_starts_with($k, 'sk_test_')) { $paso(false, 'Este probador solo funciona con una clave de prueba (sk_test_...). No se hizo ninguna llamada.'); break; }
        $precio = (string)cfg('stripe_price', '');
        $base = rtrim((string)cfg('app_url', ''), '/');
        $p = $intentar('Precio', fn() => stripe_api('GET', 'prices/' . rawurlencode($precio)));
        if ($p) $paso(!empty($p['active']) && ($p['type'] ?? '') === 'recurring' && empty($p['livemode']), 'El precio existe, está activo, es de suscripción y es de prueba');
        $paso(str_starts_with((string)cfg('stripe_webhook_secret', ''), 'whsec_'), 'stripe_webhook_secret tiene formato whsec_');
        $hooks = $intentar('Webhooks', fn() => stripe_api('GET', 'webhook_endpoints?limit=100'));
        if ($hooks) {
            $mio = null;
            foreach ($hooks['data'] ?? [] as $h) if (($h['url'] ?? '') === $base . '/stripe-webhook.php') $mio = $h;
            if ($paso($mio !== null, "Hay un webhook hacia $base/stripe-webhook.php")) {
                $necesarios = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed', 'charge.refunded', 'charge.dispute.created', 'charge.dispute.closed'];
                $tiene = $mio['enabled_events'] ?? [];
                $faltan = in_array('*', $tiene, true) ? [] : array_diff($necesarios, $tiene);
                $paso(!$faltan, $faltan ? 'Faltan eventos en el webhook: ' . implode(', ', $faltan) : 'El webhook recibe todos los eventos necesarios');
            }
        }
        $s = $intentar('Sesión de pago', fn() => stripe_api('POST', 'checkout/sessions', ['mode' => 'subscription', 'line_items[0][price]' => $precio, 'line_items[0][quantity]' => 1,
            'success_url' => $base . '/cuenta.php?pago=ok', 'cancel_url' => $base . '/cuenta.php?pago=cancelado']));
        if ($s) {
            $paso(!empty($s['url']), 'Se puede crear una sesión de pago');
            $intentar('Cerrar la sesión de prueba', fn() => stripe_api('POST', 'checkout/sessions/' . rawurlencode((string)$s['id']) . '/expire'));
        }
        echo "Falta probar a mano: pagar con la tarjeta 4242 4242 4242 4242 y ver que la cuenta pasa a Pro (docs/fase-1b/PRUEBAS-SERVICIOS-REALES.md).\n";
        break;

    case 'correo':
        $para = (string)($argv[2] ?? '');
        if (!filter_var($para, FILTER_VALIDATE_EMAIL)) { $paso(false, 'Indica a quién enviar la prueba: php bin/probar-servicios.php correo tu@correo.com'); break; }
        require __DIR__ . '/../src/correo.php';
        $por = (string)cfg('resend_api_key', '') !== '' ? 'Resend' : 'mail() de PHP';
        $paso(enviar_correo($para, 'Prueba de correo', 'Si lees esto, el envío de correos funciona. ' . date('d/m/Y H:i')), "El transporte ($por) aceptó el mensaje");
        echo "Que lo acepte no garantiza la entrega: revisa la bandeja de entrada y la de spam.\n";
        break;

    case 'ia':
        if ((string)cfg('anthropic_api_key', '') === '') $omitir('No hay anthropic_api_key en config.php.');
        if (!is_file(__DIR__ . '/../vendor/autoload.php')) $omitir('Falta la librería: ejecuta composer install.');
        if (!in_array('--confirmo-coste', $argv, true)) { $paso(false, 'Esta prueba hace una llamada de pago. Repítela añadiendo --confirmo-coste.'); break; }
        require __DIR__ . '/../src/generador.php';
        require __DIR__ . '/../src/ia.php';
        if (ia_apagada()) $omitir('La IA está apagada (php bin/ia.php estado).');
        // Prueba de administrador: llama al proveedor sin gastar el cupo de ninguna cuenta
        require_once __DIR__ . '/../src/ia_proveedor.php';
        $r = $intentar('Coach IA', fn() => rutina_valida(ia_llamar(rutina_peticion(gen_params(['dias' => '3'])))['datos']));
        $paso(!empty($r['dias']), !empty($r['dias']) ? 'El coach IA devolvió una rutina válida de ' . count($r['dias']) . ' días' : 'El coach IA no devolvió una rutina (mira var/log)');
        break;

    default:
        fwrite(STDERR, "Uso: php bin/probar-servicios.php stripe | correo <destino> | ia --confirmo-coste\n"); exit(1);
}
exit($mal ? 1 : 0);
