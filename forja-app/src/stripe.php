<?php
declare(strict_types=1);
// Stripe sin librería: Checkout (suscripción), portal de cliente, webhooks y reconciliación.
// Regla general: ante la duda no se cobra dos veces, no se da acceso sin fecha de fin y se avisa a quien administra.

const STRIPE_COBRANDO = ['active', 'trialing', 'past_due'];
const STRIPE_MUERTA = ['canceled', 'incomplete_expired'];
const STRIPE_DISPUTA_CERRADA_BIEN = ['won', 'warning_closed'];
/** En un ensayo ('entorno' => 'ensayo') una clave real deja los cobros apagados: nadie puede pagar por error. */
function stripe_real_en_ensayo(): bool { return cfg('entorno', '') === 'ensayo' && !str_starts_with((string)cfg('stripe_secret', ''), 'sk_test_'); }
function stripe_ready(): bool { return cfg('stripe_secret', '') !== '' && cfg('stripe_price', '') !== '' && !stripe_real_en_ensayo(); }

function stripe_api(string $method, string $path, array $params = [], array $headers = []): array {
    if (stripe_real_en_ensayo()) throw new RuntimeException('Stripe: el ensayo solo admite claves de prueba (sk_test_)');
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

/** GET que devuelve null si Stripe no conoce el objeto. Cualquier otro fallo lanza. */
function stripe_leer(string $ruta): ?array {
    try { return stripe_api('GET', $ruta); }
    catch (RuntimeException $e) { if (str_contains($e->getMessage(), 'resource_missing')) return null; throw $e; }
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
    // Una disputa no trae el cliente: se consulta antes. Si falla, se responde error y Stripe reintenta.
    if (str_starts_with($tipo, 'charge.dispute.') && !isset($o['customer'])) {
        $cargo = stripe_leer('charges/' . rawurlencode((string)($o['charge'] ?? '')));
        $o['customer'] = (string)($cargo['customer'] ?? '');
    }
    $uid = 0;
    $r = db_tx(function (PDO $pdo) use ($id, $tipo, $creado, $o, &$uid): string {
        $s = $pdo->prepare('SELECT 1 FROM stripe_eventos WHERE id = ?'); $s->execute([$id]);
        if ($s->fetchColumn()) return 'duplicado';
        // Si dos entregas llegan a la vez, la segunda falla aquí, se deshace y Stripe la reintenta
        $pdo->prepare('INSERT INTO stripe_eventos (id, tipo, creado, recibido) VALUES (?, ?, ?, ?)')->execute([mb_substr($id, 0, 190), mb_substr($tipo, 0, 60), $creado, now()]);
        switch ($tipo) {
            case 'checkout.session.completed':
            case 'checkout.session.async_payment_succeeded':
                return stripe_checkout($pdo, $o, $creado, $uid);
            case 'customer.subscription.created':
            case 'customer.subscription.updated':
            case 'customer.subscription.deleted':
                return stripe_suscripcion($pdo, $o, $tipo === 'customer.subscription.deleted', $creado, 0, $uid);
            case 'charge.refunded':
                return stripe_reembolso($pdo, $o, $creado);
            case 'charge.dispute.created':
            case 'charge.dispute.closed':
                return stripe_disputa($pdo, $o, $tipo === 'charge.dispute.closed', $creado, $uid);
            case 'invoice.paid':
                return stripe_pago($pdo, $o, $creado);
            case 'invoice.payment_failed':
                return stripe_pago_fallido($pdo, $o, $creado);
        }
        return 'ignorado';
    });
    if ($uid && $r !== 'duplicado') stripe_tareas_pendientes($uid);   // llamadas a Stripe, ya fuera de la transacción
    return $r;
}

/** Lo que exige hablar con Stripe: duplicadas, disputas perdidas y la fecha real del periodo. Los fallos quedan pendientes. */
function stripe_tareas_pendientes(int $uid): void {
    if ((string)cfg('stripe_secret', '') === '') return;
    try {
        stripe_resolver_duplicadas($uid);
        stripe_cancelar_disputadas($uid);
        $s = db()->prepare('SELECT stripe_sub, pro_hasta, stripe_estado, stripe_ts FROM usuarios WHERE id = ?'); $s->execute([$uid]);
        $u = $s->fetch();
        // Recién pagado (aún sin periodo confirmado): se pide ya para no depender del siguiente aviso
        if ($u && $u['stripe_sub'] && (int)$u['stripe_ts'] === 0 && ($sub = stripe_leer('subscriptions/' . rawurlencode($u['stripe_sub'])))) {
            db_tx(function (PDO $pdo) use ($sub, $uid): void { $x = 0; stripe_suscripcion($pdo, $sub, false, time(), $uid, $x); });
        }
    } catch (Throwable $e) {
        log_evento('error', ['msg' => 'Tareas de Stripe pendientes: ' . mb_substr($e->getMessage(), 0, 200), 'usuario' => $uid]);
    }
}

function stripe_usuario(PDO $pdo, string $donde, $valor): ?array {
    $s = $pdo->prepare("SELECT id, plan, pro_hasta, stripe_customer, stripe_sub, stripe_estado, stripe_ts, pro_bloqueo, pro_bloqueo_ts, ultimo_pago_ts, pago_fallido_ts, checkout_id FROM usuarios WHERE $donde = ? LIMIT 1" . for_update());
    $s->execute([$valor]);
    return $s->fetch() ?: null;
}

function stripe_anotar_duplicada(PDO $pdo, int $uid, string $sub): string {
    $s = $pdo->prepare('SELECT 1 FROM stripe_duplicadas WHERE sub = ?'); $s->execute([$sub]);
    if (!$s->fetchColumn()) $pdo->prepare("INSERT INTO stripe_duplicadas (sub, usuario_id, estado, creado) VALUES (?, ?, 'pendiente', ?)")->execute([$sub, $uid, now()]);
    log_evento('suscripcion_duplicada', ['usuario' => $uid, 'nueva' => $sub]);
    return 'duplicada';
}

function stripe_checkout(PDO $pdo, array $o, int $creado, int &$uid): string {
    if (($o['mode'] ?? 'subscription') !== 'subscription') return 'ignorado';
    // El checkout puede completarse sin dinero todavía (métodos diferidos): solo cuenta si está pagado
    if (!in_array($o['payment_status'] ?? '', ['paid', 'no_payment_required'], true)) return 'sin_pago';
    $u = stripe_usuario($pdo, 'id', (int)($o['client_reference_id'] ?? 0));
    $sub = (string)($o['subscription'] ?? ''); $cus = (string)($o['customer'] ?? '');
    if (!$u) {
        alerta('pago_sin_cuenta', 'Llegó un pago de una cuenta que no existe (suscripción ' . mb_substr($sub, 0, 40) . '). Revisa y reembolsa en Stripe.', mb_substr($sub, 0, 80));
        return 'usuario_desconocido';
    }
    $uid = (int)$u['id'];
    // La sesión guardada ya se usó
    if ($u['checkout_id'] !== null) $pdo->prepare('UPDATE usuarios SET checkout_id = NULL, checkout_url = NULL, checkout_expira = 0, checkout_n = checkout_n + 1 WHERE id = ?')->execute([$uid]);
    $misma = $sub !== '' && $u['stripe_sub'] === $sub;
    if ($misma && $u['stripe_estado'] === 'canceled') return 'ya_cancelada';
    if (!$misma && stripe_sub_viva($u)) return stripe_anotar_duplicada($pdo, $uid, $sub);
    if ($u['pro_bloqueo'] === 'reembolso' && $creado > (int)$u['pro_bloqueo_ts']) $pdo->prepare('UPDATE usuarios SET pro_bloqueo = NULL WHERE id = ?')->execute([$uid]);
    if ($misma && $u['pro_hasta']) { $pdo->prepare('UPDATE usuarios SET stripe_customer = ? WHERE id = ?')->execute([$cus, $uid]); return 'pro'; }
    // Fecha provisional de 3 días: la real llega con la suscripción (o la pide stripe_tareas_pendientes)
    $pdo->prepare("UPDATE usuarios SET plan='pro', pro_hasta=?, stripe_customer=?, stripe_sub=?, stripe_estado='active', stripe_ts=0, stripe_cancela=0 WHERE id=?")
        ->execute([date('Y-m-d H:i:s', time() + 3 * 86400), $cus, $sub, $uid]);
    return 'pro';
}

/** Fin del periodo pagado: en versiones nuevas de la API viene en cada elemento de la suscripción. */
function stripe_fin_periodo(array $o): ?int {
    if (!empty($o['current_period_end'])) return (int)$o['current_period_end'];
    $fines = array_filter(array_map(fn($i) => (int)($i['current_period_end'] ?? 0), $o['items']['data'] ?? []));
    return $fines ? max($fines) : null;
}

function stripe_suscripcion(PDO $pdo, array $o, bool $borrada, int $creado, int $forzarUid, int &$uid): string {
    $sub = (string)($o['id'] ?? ''); $cus = (string)($o['customer'] ?? '');
    if ($sub === '') return 'evento_incompleto';
    $estado = $borrada ? 'canceled' : (string)($o['status'] ?? '');
    $u = ($forzarUid ? stripe_usuario($pdo, 'id', $forzarUid) : null)
        ?? stripe_usuario($pdo, 'stripe_sub', $sub)
        ?? (!empty($o['metadata']['uid']) ? stripe_usuario($pdo, 'id', (int)$o['metadata']['uid']) : null)
        ?? ($cus !== '' ? stripe_usuario($pdo, 'stripe_customer', $cus) : null);
    if (!$u) return 'usuario_desconocido';
    $uid = (int)$u['id'];
    if (!empty($u['stripe_sub']) && $u['stripe_sub'] !== $sub) {
        // Otra suscripción: si la actual sigue en curso es un cobro doble; si no, la sustituye una que esté activa
        if (!in_array($estado, STRIPE_COBRANDO, true)) return 'otra_suscripcion';
        if (stripe_sub_viva($u)) return stripe_anotar_duplicada($pdo, $uid, $sub);
        if ($estado === 'past_due') return 'otra_suscripcion';
        $u['stripe_ts'] = 0; $u['stripe_estado'] = null;
    }
    if ($creado < (int)$u['stripe_ts']) return 'atrasado';
    if ($u['stripe_sub'] === $sub && $u['stripe_estado'] === 'canceled') return 'ya_cancelada';   // en Stripe es definitivo

    $plan = $u['plan']; $hasta = $u['pro_hasta'];
    if (in_array($estado, ['active', 'trialing'], true)) {
        $fin = stripe_fin_periodo($o);
        $plan = 'pro';
        $hasta = date('Y-m-d H:i:s', $fin ? $fin + 3 * 86400 : time() + 35 * 86400);   // margen para el aviso de renovación; nunca sin fecha
    } elseif ($estado === 'past_due') {
        // Stripe reintenta el cobro: unos días de gracia. min() hace que repetir el aviso no los alargue.
        if ($plan === 'pro') { $tope = date('Y-m-d H:i:s', time() + max(0, (int)cfg('stripe_gracia_dias', 7)) * 86400); $hasta = $hasta ? min($hasta, $tope) : $tope; }
    } elseif (in_array($estado, ['canceled', 'unpaid', 'incomplete_expired', 'paused'], true)) {
        $plan = 'free'; $hasta = null;
    } else {
        return 'sin_cambios';   // 'incomplete': aún no hay cobro
    }
    // Cancelación programada (desde aquí o desde el portal): sigue siendo Pro hasta esa fecha
    $cancela = $plan === 'pro' && (!empty($o['cancel_at_period_end']) || !empty($o['cancel_at'])) ? (int)(($o['cancel_at'] ?? 0) ?: stripe_fin_periodo($o)) : 0;
    $pdo->prepare('UPDATE usuarios SET plan=?, pro_hasta=?, stripe_customer=?, stripe_sub=?, stripe_estado=?, stripe_ts=?, stripe_cancela=? WHERE id=?')
        ->execute([$plan, $hasta, $cus !== '' ? $cus : $u['stripe_customer'], $sub, mb_substr($estado, 0, 20), $creado, $cancela, $u['id']]);
    return $plan === 'pro' ? 'pro' : 'gratis';
}

// ---------- reembolsos, disputas y pagos ----------
function stripe_reembolso(PDO $pdo, array $o, int $creado): string {
    $u = !empty($o['customer']) ? stripe_usuario($pdo, 'stripe_customer', (string)$o['customer']) : null;
    stripe_movimiento($pdo, (string)($o['id'] ?? ''), 'devolucion', $u, (int)($o['amount_refunded'] ?? 0), (string)($o['currency'] ?? ''), $creado);
    if (!$u) return 'usuario_desconocido';
    $clave = mb_substr((string)($o['id'] ?? ''), 0, 80);
    if (empty($o['refunded'])) { alerta('reembolso_parcial', 'Reembolso parcial de la cuenta ' . $u['id'] . ': el acceso no cambia.', $clave); return 'parcial'; }
    alerta('reembolso', 'Reembolso total de la cuenta ' . $u['id'] . '. Revisa si hay que cancelar su suscripción en Stripe.', $clave);
    if (!cfg('stripe_reembolso_quita_pro', true)) return 'reembolso_anotado';
    if ($creado < (int)$u['ultimo_pago_ts']) return 'atrasado';   // ya volvió a pagar después
    if ($u['pro_bloqueo'] !== 'disputa') $pdo->prepare("UPDATE usuarios SET pro_bloqueo = 'reembolso', pro_bloqueo_ts = ? WHERE id = ?")->execute([$creado, $u['id']]);
    return 'suspendido';
}

/** Dinero confirmado por un aviso firmado de Stripe. Repetir el aviso no suma dos veces. */
function stripe_movimiento(PDO $pdo, string $id, string $tipo, ?array $u, int $importe, string $moneda, int $creado): void {
    $id = mb_substr($id, 0, 80);
    if ($id === '' || $importe <= 0 || !preg_match('/^[a-z]{3}$/i', $moneda)) return;
    $s = $pdo->prepare('SELECT importe FROM pagos WHERE id = ?'); $s->execute([$id]);
    $antes = $s->fetchColumn();
    if ($antes === false) $pdo->prepare('INSERT INTO pagos (id, tipo, usuario_id, importe, moneda, creado) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$id, $tipo, $u ? $u['id'] : null, $importe, strtolower($moneda), $creado]);
    elseif ($importe > (int)$antes) $pdo->prepare('UPDATE pagos SET importe = ? WHERE id = ?')->execute([$importe, $id]);   // devolución acumulada
}

function stripe_pago_fallido(PDO $pdo, array $o, int $creado): string {
    $u = !empty($o['customer']) ? stripe_usuario($pdo, 'stripe_customer', (string)$o['customer']) : null;
    if (!$u) return 'usuario_desconocido';
    if ($creado <= (int)$u['ultimo_pago_ts']) return 'atrasado';
    $pdo->prepare('UPDATE usuarios SET pago_fallido_ts = ? WHERE id = ?')->execute([max($creado, (int)$u['pago_fallido_ts']), $u['id']]);
    return 'pago_fallido';
}

/** Cancela al final del periodo, o deshace la cancelación, la suscripción de esta cuenta. */
function stripe_renovacion(array $u, bool $cancelar): void {
    $sub = stripe_api('POST', 'subscriptions/' . rawurlencode((string)$u['stripe_sub']), ['cancel_at_period_end' => $cancelar ? 'true' : 'false']);
    db_tx(function (PDO $pdo) use ($sub, $u): void { $x = 0; stripe_suscripcion($pdo, $sub, false, time(), (int)$u['id'], $x); });
    log_evento($cancelar ? 'suscripcion_cancelada' : 'suscripcion_reactivada', ['usuario' => (int)$u['id']]);
}

function stripe_pago(PDO $pdo, array $o, int $creado): string {
    $u = !empty($o['customer']) ? stripe_usuario($pdo, 'stripe_customer', (string)$o['customer']) : null;
    stripe_movimiento($pdo, (string)($o['id'] ?? ''), 'cobro', $u, (int)($o['amount_paid'] ?? 0), (string)($o['currency'] ?? ''), $creado);
    if (!$u || (int)($o['amount_paid'] ?? 0) <= 0) return 'ignorado';
    if ($creado >= (int)$u['pago_fallido_ts']) $pdo->prepare('UPDATE usuarios SET pago_fallido_ts = 0 WHERE id = ?')->execute([$u['id']]);
    $pdo->prepare('UPDATE usuarios SET ultimo_pago_ts = ? WHERE id = ?')->execute([max($creado, (int)$u['ultimo_pago_ts']), $u['id']]);
    if ($u['pro_bloqueo'] === 'reembolso' && $creado > (int)$u['pro_bloqueo_ts']) $pdo->prepare('UPDATE usuarios SET pro_bloqueo = NULL WHERE id = ?')->execute([$u['id']]);
    return 'pago';
}

function stripe_disputa(PDO $pdo, array $o, bool $cerrada, int $creado, int &$uid): string {
    $id = mb_substr((string)($o['id'] ?? ''), 0, 80); $estado = mb_substr((string)($o['status'] ?? 'needs_response'), 0, 30);
    $u = !empty($o['customer']) ? stripe_usuario($pdo, 'stripe_customer', (string)$o['customer']) : null;
    if ($id === '' || !$u) { alerta('disputa', 'Disputa sin cuenta asociada: revísala en Stripe.', $id); return 'usuario_desconocido'; }
    $uid = (int)$u['id'];
    if (str_starts_with($estado, 'warning') && !$cerrada) { alerta('disputa', 'Consulta previa de un banco sobre la cuenta ' . $uid . ': respóndela en Stripe.', $id); return 'consulta'; }
    $s = $pdo->prepare('SELECT estado FROM stripe_disputas WHERE id = ?'); $s->execute([$id]); $previo = $s->fetchColumn();
    $finales = array_merge(STRIPE_DISPUTA_CERRADA_BIEN, ['lost']);
    if ($previo !== false && !$cerrada && in_array($previo, $finales, true)) return 'atrasado';   // el cierre ya llegó
    if ($previo === false) $pdo->prepare('INSERT INTO stripe_disputas (id, usuario_id, estado, creado) VALUES (?, ?, ?, ?)')->execute([$id, $uid, $estado, $creado]);
    else $pdo->prepare('UPDATE stripe_disputas SET estado = ? WHERE id = ?')->execute([$estado, $id]);
    $s = $pdo->prepare("SELECT COUNT(*) FROM stripe_disputas WHERE usuario_id = ? AND estado NOT IN ('won', 'warning_closed')"); $s->execute([$uid]);
    if ((int)$s->fetchColumn() > 0) {
        $pdo->prepare("UPDATE usuarios SET pro_bloqueo = 'disputa', pro_bloqueo_ts = ? WHERE id = ?")->execute([$creado, $uid]);
        alerta('disputa', 'Disputa (' . $estado . ') en la cuenta ' . $uid . '. Responde en Stripe antes del plazo.', $id);
        return 'suspendido';
    }
    if ($u['pro_bloqueo'] === 'disputa') $pdo->prepare('UPDATE usuarios SET pro_bloqueo = NULL WHERE id = ?')->execute([$uid]);
    alerta_resolver('disputa', $id);
    return 'disputa_ganada';
}

/** Tras perder una disputa no se sigue cobrando. */
function stripe_cancelar_disputadas(int $uid): void {
    $s = db()->prepare("SELECT u.stripe_sub, u.stripe_estado FROM usuarios u JOIN stripe_disputas d ON d.usuario_id = u.id WHERE u.id = ? AND d.estado = 'lost'");
    $s->execute([$uid]);
    $u = $s->fetch();
    if (!$u || !$u['stripe_sub'] || in_array((string)$u['stripe_estado'], STRIPE_MUERTA, true)) return;
    stripe_cancelar_sub($u['stripe_sub']);
    db()->prepare("UPDATE usuarios SET plan = 'free', pro_hasta = NULL, stripe_estado = 'canceled', stripe_ts = ? WHERE id = ?")->execute([time(), $uid]);
    log_evento('suscripcion_cancelada', ['usuario' => $uid, 'motivo' => 'disputa_perdida']);
}

function stripe_cancelar_sub(string $sub): void {
    try { stripe_api('DELETE', 'subscriptions/' . rawurlencode($sub)); }
    catch (RuntimeException $e) { if (!str_contains($e->getMessage(), 'resource_missing')) throw $e; }
}

/**
 * Cobros dobles pendientes. Antes de cancelar nada se pregunta a Stripe cuál sigue cobrando:
 * si las dos cobran se cancela la nueva (el reembolso se hace a mano); si la anterior ya no, se adopta la nueva.
 */
function stripe_resolver_duplicadas(int $uid): void {
    $s = db()->prepare("SELECT sub FROM stripe_duplicadas WHERE usuario_id = ? AND estado = 'pendiente'"); $s->execute([$uid]);
    foreach ($s->fetchAll(PDO::FETCH_COLUMN) as $sub) {
        $marcar = fn(string $e) => db()->prepare('UPDATE stripe_duplicadas SET estado = ? WHERE sub = ?')->execute([$e, $sub]);
        $nueva = stripe_leer('subscriptions/' . rawurlencode($sub));
        if (!$nueva || !in_array($nueva['status'] ?? '', STRIPE_COBRANDO, true)) { $marcar('resuelta'); continue; }
        $q = db()->prepare('SELECT stripe_sub FROM usuarios WHERE id = ?'); $q->execute([$uid]);
        $actualId = (string)$q->fetchColumn();
        if ($actualId === $sub) { $marcar('resuelta'); continue; }
        $actual = $actualId !== '' ? stripe_leer('subscriptions/' . rawurlencode($actualId)) : null;
        $ea = (string)($actual['status'] ?? 'canceled');
        $ganaNueva = in_array($ea, STRIPE_MUERTA, true) || (!in_array($ea, ['active', 'trialing'], true) && in_array($nueva['status'], ['active', 'trialing'], true));
        $perdedora = $ganaNueva ? (in_array($ea, STRIPE_MUERTA, true) ? '' : $actualId) : $sub;
        if ($perdedora !== '') {
            if (!cfg('stripe_cancelar_duplicadas', true)) { alerta('suscripcion_duplicada', 'La cuenta ' . $uid . ' tiene dos suscripciones cobrando. Cancela y reembolsa una en Stripe.', $sub); $marcar('revisar'); continue; }
            stripe_cancelar_sub($perdedora);
            alerta('suscripcion_duplicada', 'Cuenta ' . $uid . ': se canceló la suscripción repetida ' . $perdedora . '. Revisa en Stripe si hay que reembolsar un cobro.', $sub);
        }
        if ($ganaNueva) db_tx(function (PDO $pdo) use ($nueva, $actual, $uid): void {
            $pdo->prepare("UPDATE usuarios SET plan = 'free', pro_hasta = NULL, stripe_estado = 'canceled' WHERE id = ?")->execute([$uid]);
            $x = 0; stripe_suscripcion($pdo, $nueva, false, time(), $uid, $x);
        });
        $marcar('resuelta');
    }
}

// ---------- sesión de pago ----------
/** Devuelve la URL de pago: reutiliza la sesión abierta, para no poder pagar dos veces. */
function stripe_iniciar_checkout(array $u, string $base): string {
    $uid = (int)$u['id'];
    if (!empty($u['stripe_customer']) || !empty($u['checkout_id'])) {
        stripe_sincronizar_usuario($uid);   // quizá ya pagó y el aviso no llegó
        $u = stripe_fila($uid);
        if (is_pro($u) || stripe_sub_viva($u)) return $base . '/cuenta.php?pago=ok';
        if ($u['checkout_id'] && (int)$u['checkout_expira'] > time() + 60) return (string)$u['checkout_url'];
    } else $u = stripe_fila($uid);

    $p = ['mode' => 'subscription', 'line_items[0][price]' => cfg('stripe_price'), 'line_items[0][quantity]' => 1,
        'client_reference_id' => $uid, 'allow_promotion_codes' => 'true', 'subscription_data[metadata][uid]' => $uid,
        'success_url' => $base . '/cuenta.php?pago=ok', 'cancel_url' => $base . '/cuenta.php?pago=cancelado'];
    if (!empty($u['stripe_customer'])) $p['customer'] = $u['stripe_customer']; else $p['customer_email'] = $u['email'];
    // Peticiones simultáneas usan la misma clave y Stripe devuelve la misma sesión
    $n = (int)$u['checkout_n'];
    $clave = 'rir-co-' . $uid . '-' . $n . '-' . substr(hash('sha256', http_build_query($p)), 0, 16);
    try { $s = stripe_api('POST', 'checkout/sessions', $p, ['Idempotency-Key: ' . $clave]); }
    catch (RuntimeException $e) { if ($e->getCode() !== 409) throw $e; sleep(1); $s = stripe_api('POST', 'checkout/sessions', $p, ['Idempotency-Key: ' . $clave]); }
    db()->prepare('UPDATE usuarios SET checkout_id = ?, checkout_url = ?, checkout_expira = ? WHERE id = ? AND checkout_n = ?')
        ->execute([(string)($s['id'] ?? ''), (string)$s['url'], (int)($s['expires_at'] ?? time() + 23 * 3600), $uid, $n]);
    return (string)$s['url'];
}

function stripe_fila(int $uid): array {
    $s = db()->prepare('SELECT id, email, plan, pro_hasta, pro_bloqueo, stripe_customer, stripe_sub, stripe_estado, checkout_id, checkout_url, checkout_expira, checkout_n FROM usuarios WHERE id = ?');
    $s->execute([$uid]);
    return $s->fetch() ?: [];
}

/** Suscripciones de Stripe que pertenecen a esta cuenta: las del cliente y la guardada. */
function stripe_subs_de(array $u): array {
    $subs = [];
    if (!empty($u['stripe_customer'])) {
        // null = Stripe no conoce ese cliente (p. ej. se creó con las claves de otro modo): no tiene suscripciones aquí
        $l = stripe_leer('subscriptions?customer=' . rawurlencode($u['stripe_customer']) . '&status=all&limit=100');
        foreach (($l['data'] ?? []) as $x) if (!empty($x['id'])) $subs[$x['id']] = $x;
    }
    if (!empty($u['stripe_sub']) && !isset($subs[$u['stripe_sub']]) && ($x = stripe_leer('subscriptions/' . rawurlencode($u['stripe_sub'])))) $subs[$u['stripe_sub']] = $x;
    return $subs;
}

/** Pone la cuenta como dice Stripe (reconciliación). Lanza si Stripe no responde: entonces no se cambia nada. */
function stripe_sincronizar_usuario(int $uid): void {
    $u = stripe_fila($uid);
    if (!$u) return;
    if ($u['checkout_id']) {
        $s = stripe_leer('checkout/sessions/' . rawurlencode($u['checkout_id']));
        if ($s && ($s['status'] ?? '') === 'complete') db_tx(function (PDO $pdo) use ($s): void { $x = 0; stripe_checkout($pdo, $s, time(), $x); });
        if (!$s || ($s['status'] ?? '') !== 'open')
            db()->prepare('UPDATE usuarios SET checkout_id = NULL, checkout_url = NULL, checkout_expira = 0, checkout_n = checkout_n + 1 WHERE id = ? AND checkout_id = ?')->execute([$uid, $u['checkout_id']]);
        $u = stripe_fila($uid);
    }
    $subs = stripe_subs_de($u);
    if (!empty($u['stripe_sub']) && !isset($subs[$u['stripe_sub']]) && !in_array((string)$u['stripe_estado'], STRIPE_MUERTA, true))
        alerta('suscripcion_desconocida', 'Stripe no conoce la suscripción de la cuenta ' . $uid . '. No se cambia nada (¿claves de otro modo?).', (string)$uid);
    // Primero la guardada, después las demás que estén cobrando (sustituyen o quedan como duplicadas)
    $orden = [];
    if (!empty($u['stripe_sub']) && isset($subs[$u['stripe_sub']])) $orden[] = $subs[$u['stripe_sub']];
    foreach ($subs as $id => $x) if ($id !== $u['stripe_sub'] && in_array($x['status'] ?? '', STRIPE_COBRANDO, true)) $orden[] = $x;
    foreach ($orden as $x) db_tx(function (PDO $pdo) use ($x, $uid): void { $n = 0; stripe_suscripcion($pdo, $x, false, time(), $uid, $n); });
    stripe_resolver_duplicadas($uid);
    stripe_cancelar_disputadas($uid);
}

/** Cancela la suscripción antes de borrar la cuenta. Devuelve '' si todo bien, o el motivo para no borrar. */
function stripe_cancelar_de(array $u): string {
    $u = stripe_fila((int)$u['id']);
    $guardada = !empty($u['stripe_sub']) && !in_array((string)$u['stripe_estado'], STRIPE_MUERTA, true);
    $aviso = 'No pudimos cancelar tu suscripción, así que no borramos la cuenta. Cancélala en “Gestionar suscripción” o inténtalo más tarde.';
    // Ante la duda (estado desconocido) se intenta cancelar: es peor seguir cobrando
    if ((string)cfg('stripe_secret', '') === '') return $guardada ? $aviso : '';
    try {
        if ($u['checkout_id']) {
            $s = stripe_leer('checkout/sessions/' . rawurlencode($u['checkout_id']));
            if ($s && ($s['status'] ?? '') === 'open') stripe_api('POST', 'checkout/sessions/' . rawurlencode($u['checkout_id']) . '/expire');
            elseif ($s && ($s['status'] ?? '') === 'complete') { stripe_sincronizar_usuario((int)$u['id']); $u = stripe_fila((int)$u['id']); $guardada = !empty($u['stripe_sub']); }
        }
        $cancelar = $guardada ? [$u['stripe_sub'] => true] : [];
        if (!empty($u['stripe_customer']))
            foreach (stripe_subs_de(['stripe_customer' => $u['stripe_customer']]) as $id => $x) if (!in_array($x['status'] ?? '', STRIPE_MUERTA, true)) $cancelar[$id] = true;
        $s = db()->prepare('SELECT sub FROM stripe_duplicadas WHERE usuario_id = ?'); $s->execute([$u['id']]);
        foreach ($s->fetchAll(PDO::FETCH_COLUMN) as $id) {
            $x = stripe_leer('subscriptions/' . rawurlencode($id));
            if ($x && !in_array($x['status'] ?? '', STRIPE_MUERTA, true)) $cancelar[$id] = true;
        }
        foreach (array_keys($cancelar) as $id) stripe_cancelar_sub((string)$id);
        if ($cancelar) log_evento('suscripcion_cancelada', ['usuario' => (int)$u['id'], 'cuantas' => count($cancelar)]);
        return '';
    } catch (Throwable $e) {
        log_evento('error', ['msg' => 'No se pudo cancelar la suscripción: ' . mb_substr($e->getMessage(), 0, 200), 'usuario' => (int)$u['id']]);
        alerta('borrado_bloqueado', 'No se pudo borrar la cuenta ' . (int)$u['id'] . ' porque Stripe no respondió. Si se repite, revisa las claves.', (string)$u['id']);
        return $aviso;
    }
}
