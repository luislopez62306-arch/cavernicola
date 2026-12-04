<?php
declare(strict_types=1);
// Stripe sin librería: Checkout (suscripción), portal de cliente y verificación de webhooks.
function stripe_ready(): bool { return cfg('stripe_secret', '') !== '' && cfg('stripe_price', '') !== ''; }

function stripe_api(string $method, string $path, array $params = []): array {
    $ch = curl_init('https://api.stripe.com/v1/' . ltrim($path, '/'));
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15,
        CURLOPT_USERPWD => cfg('stripe_secret') . ':', CURLOPT_POSTFIELDS => http_build_query($params)]);
    $r = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
    $j = is_string($r) ? json_decode($r, true) : null;
    if (!is_array($j) || $code >= 400) throw new RuntimeException('Stripe: ' . ($j['error']['message'] ?? "HTTP $code"));
    return $j;
}

/** Valida la cabecera Stripe-Signature (HMAC-SHA256 de "t.payload", tolerancia 5 min). */
function stripe_firma_valida(string $payload, string $header, string $secret, int $tol = 300, ?int $ahora = null): bool {
    $t = null; $sigs = [];
    foreach (explode(',', $header) as $p) { [$k, $v] = array_pad(explode('=', trim($p), 2), 2, ''); if ($k === 't') $t = (int)$v; if ($k === 'v1') $sigs[] = $v; }
    if (!$t || !$sigs || abs(($ahora ?? time()) - $t) > $tol) return false;
    $esperada = hash_hmac('sha256', $t . '.' . $payload, $secret);
    foreach ($sigs as $s) if (hash_equals($esperada, $s)) return true;
    return false;
}

/** Aplica un evento de Stripe a la tabla usuarios. */
function stripe_aplicar_evento(array $ev): void {
    $o = $ev['data']['object'] ?? [];
    switch ($ev['type'] ?? '') {
        case 'checkout.session.completed':
            $uid = (int)($o['client_reference_id'] ?? 0); if (!$uid) return;
            db()->prepare("UPDATE usuarios SET plan='pro', pro_hasta=NULL, stripe_customer=?, stripe_sub=? WHERE id=?")
                ->execute([$o['customer'] ?? null, $o['subscription'] ?? null, $uid]);
            break;
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted':
            $activa = in_array($o['status'] ?? '', ['active', 'trialing'], true) && ($ev['type'] !== 'customer.subscription.deleted');
            $fin = isset($o['current_period_end']) ? date('Y-m-d H:i:s', (int)$o['current_period_end']) : null;
            if ($activa) db()->prepare("UPDATE usuarios SET plan='pro', pro_hasta=? WHERE stripe_customer=?")->execute([$fin, $o['customer'] ?? '']);
            else db()->prepare("UPDATE usuarios SET plan='free', pro_hasta=NULL WHERE stripe_customer=?")->execute([$o['customer'] ?? '']);
            break;
    }
}
