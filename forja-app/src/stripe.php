<?php
declare(strict_types=1);
// Stripe sin librería: Checkout (suscripción), portal de cliente y verificación de webhooks.
function stripe_ready(): bool { return cfg('stripe_secret', '') !== '' && cfg('stripe_price', '') !== ''; }

function stripe_api(string $method, string $path, array $params = [], array $headers = []): array {
    // stripe_api_base solo existe para las pruebas (servidor falso local); en producción no se define.
    $ch = curl_init(rtrim((string)cfg('stripe_api_base', 'https://api.stripe.com/v1/'), '/') . '/' . ltrim($path, '/'));
    $op = [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15,
        CURLOPT_USERPWD => cfg('stripe_secret') . ':', CURLOPT_HTTPHEADER => $headers];
    if ($params) $op[CURLOPT_POSTFIELDS] = http_build_query($params);
    curl_setopt_array($ch, $op);
    $r = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
    $j = is_string($r) ? json_decode($r, true) : null;
    if (!is_array($j) || $code < 200 || $code >= 300) throw new RuntimeException('Stripe: ' . ($j['error']['code'] ?? '') . ' ' . ($j['error']['message'] ?? "HTTP $code"), $code);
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

/** ¿Tiene una suscripción en curso (que hay que gestionar en el portal en vez de crear otra)? */
function stripe_sub_viva(array $u): bool {
    if (empty($u['stripe_sub'])) return false;
    $estado = (string)($u['stripe_estado'] ?? '');
    if ($estado === '') return ($u['plan'] ?? '') === 'pro';   // cuentas anteriores a guardar el estado
    return !in_array($estado, ['canceled', 'incomplete_expired'], true);
}

/**
 * Aplica un evento de Stripe UNA sola vez y sin retroceder en el tiempo.
 * Devuelve una etiqueta con lo que hizo (para el registro).
 */
function stripe_aplicar_evento(array $ev): string {
    $id = (string)($ev['id'] ?? ''); $tipo = (string)($ev['type'] ?? '');
    $creado = (int)($ev['created'] ?? 0);
    $o = $ev['data']['object'] ?? [];
    if ($id === '' || !is_array($o)) return 'evento_incompleto';
    return db_tx(function (PDO $pdo) use ($id, $tipo, $creado, $o): string {
        $s = $pdo->prepare('SELECT 1 FROM stripe_eventos WHERE id = ?'); $s->execute([$id]);
        if ($s->fetchColumn()) return 'duplicado';
        // Si dos entregas llegan a la vez, la segunda falla aquí, se deshace y Stripe la reintenta
        $pdo->prepare('INSERT INTO stripe_eventos (id, tipo, creado, recibido) VALUES (?, ?, ?, ?)')->execute([mb_substr($id, 0, 190), mb_substr($tipo, 0, 60), $creado, now()]);
        switch ($tipo) {
            case 'checkout.session.completed':
            case 'checkout.session.async_payment_succeeded':
                return stripe_checkout($pdo, $o);
            case 'customer.subscription.created':
            case 'customer.subscription.updated':
            case 'customer.subscription.deleted':
                return stripe_suscripcion($pdo, $o, $tipo === 'customer.subscription.deleted', $creado);
        }
        return 'ignorado';
    });
}

function stripe_usuario(PDO $pdo, string $donde, $valor): ?array {
    $s = $pdo->prepare("SELECT id, plan, pro_hasta, stripe_customer, stripe_sub, stripe_estado, stripe_ts FROM usuarios WHERE $donde = ? LIMIT 1" . for_update());
    $s->execute([$valor]);
    return $s->fetch() ?: null;
}

function stripe_checkout(PDO $pdo, array $o): string {
    if (($o['mode'] ?? 'subscription') !== 'subscription') return 'ignorado';
    // El checkout puede completarse sin dinero todavía (métodos diferidos): solo cuenta si está pagado
    if (!in_array($o['payment_status'] ?? '', ['paid', 'no_payment_required'], true)) return 'sin_pago';
    $u = stripe_usuario($pdo, 'id', (int)($o['client_reference_id'] ?? 0));
    if (!$u) return 'usuario_desconocido';
    $sub = (string)($o['subscription'] ?? ''); $cus = (string)($o['customer'] ?? '');
    $misma = $sub !== '' && $u['stripe_sub'] === $sub;
    if ($misma && $u['stripe_estado'] === 'canceled') return 'ya_cancelada';
    if (!$misma && stripe_sub_viva($u) && is_pro($u)) {
        log_evento('suscripcion_duplicada', ['usuario' => (int)$u['id'], 'nueva' => $sub]);   // revisar y reembolsar en Stripe
        return 'duplicada';
    }
    if ($misma && $u['pro_hasta']) { $pdo->prepare('UPDATE usuarios SET stripe_customer = ? WHERE id = ?')->execute([$cus, $u['id']]); return 'pro'; }
    $pdo->prepare("UPDATE usuarios SET plan='pro', pro_hasta=NULL, stripe_customer=?, stripe_sub=?, stripe_estado='active', stripe_ts=? WHERE id=?")
        ->execute([$cus, $sub, $misma ? (int)$u['stripe_ts'] : 0, $u['id']]);
    return 'pro';
}

/** Fin del periodo pagado: en versiones nuevas de la API viene en cada elemento de la suscripción. */
function stripe_fin_periodo(array $o): ?int {
    if (!empty($o['current_period_end'])) return (int)$o['current_period_end'];
    $fines = array_filter(array_map(fn($i) => (int)($i['current_period_end'] ?? 0), $o['items']['data'] ?? []));
    return $fines ? max($fines) : null;
}

function stripe_suscripcion(PDO $pdo, array $o, bool $borrada, int $creado): string {
    $sub = (string)($o['id'] ?? ''); $cus = (string)($o['customer'] ?? '');
    if ($sub === '') return 'evento_incompleto';
    $estado = $borrada ? 'canceled' : (string)($o['status'] ?? '');
    $u = stripe_usuario($pdo, 'stripe_sub', $sub)
        ?? (!empty($o['metadata']['uid']) ? stripe_usuario($pdo, 'id', (int)$o['metadata']['uid']) : null)
        ?? ($cus !== '' ? stripe_usuario($pdo, 'stripe_customer', $cus) : null);
    if (!$u) return 'usuario_desconocido';
    if (!empty($u['stripe_sub']) && $u['stripe_sub'] !== $sub) {
        // Evento de otra suscripción: solo la sustituye si la actual ya no cobra y la nueva está activa
        if ((stripe_sub_viva($u) && is_pro($u)) || !in_array($estado, ['active', 'trialing'], true)) return 'otra_suscripcion';
        $u['stripe_ts'] = 0; $u['stripe_estado'] = null;
    }
    if ($creado < (int)$u['stripe_ts']) return 'atrasado';
    if ($u['stripe_sub'] === $sub && $u['stripe_estado'] === 'canceled') return 'ya_cancelada';   // en Stripe es definitivo

    $plan = $u['plan']; $hasta = $u['pro_hasta'];
    if (in_array($estado, ['active', 'trialing'], true)) {
        $fin = stripe_fin_periodo($o);
        $plan = 'pro';
        $hasta = $fin ? date('Y-m-d H:i:s', $fin + 3 * 86400) : null;   // 3 días de margen para el aviso de renovación
    } elseif ($estado === 'past_due') {
        // Stripe está reintentando el cobro: se conserva lo que tenía, con un tope
        if ($plan === 'pro' && !$hasta) $hasta = date('Y-m-d H:i:s', time() + 7 * 86400);
    } elseif (in_array($estado, ['canceled', 'unpaid', 'incomplete_expired', 'paused'], true)) {
        $plan = 'free'; $hasta = null;
    } else {
        return 'sin_cambios';   // 'incomplete': aún no hay cobro
    }
    $pdo->prepare('UPDATE usuarios SET plan=?, pro_hasta=?, stripe_customer=?, stripe_sub=?, stripe_estado=?, stripe_ts=? WHERE id=?')
        ->execute([$plan, $hasta, $cus !== '' ? $cus : $u['stripe_customer'], $sub, mb_substr($estado, 0, 20), $creado, $u['id']]);
    return $plan === 'pro' ? 'pro' : 'gratis';
}

/** Cancela la suscripción antes de borrar la cuenta. Devuelve '' si todo bien, o el motivo para no borrar. */
function stripe_cancelar_de(array $u): string {
    // Ante la duda (estado desconocido) se intenta cancelar: es peor seguir cobrando
    if (empty($u['stripe_sub']) || in_array((string)($u['stripe_estado'] ?? ''), ['canceled', 'incomplete_expired'], true)) return '';
    $aviso = 'No pudimos cancelar tu suscripción, así que no borramos la cuenta. Cancélala en “Gestionar suscripción” o inténtalo más tarde.';
    if ((string)cfg('stripe_secret', '') === '') return $aviso;
    try {
        stripe_api('DELETE', 'subscriptions/' . rawurlencode((string)$u['stripe_sub']));
        log_evento('suscripcion_cancelada', ['usuario' => (int)$u['id']]);
        return '';
    } catch (Throwable $e) {
        if (str_contains($e->getMessage(), 'resource_missing')) return '';
        log_evento('error', ['msg' => 'No se pudo cancelar la suscripción: ' . mb_substr($e->getMessage(), 0, 200), 'usuario' => (int)$u['id']]);
        return $aviso;
    }
}
