<?php
declare(strict_types=1);
// Permisos de administración, auditoría y consultas del panel.
// El permiso solo se concede desde la consola (bin/admin.php): ninguna petición web puede crearlo.
// El panel enseña cuentas, cobros y contadores; nunca conversaciones, entrenamientos, medidas ni respuestas de salud.

const ADMIN_POR_PAGINA = 25;

function es_admin(?array $u): bool {
    if (!$u) return false;
    try { $s = db()->prepare('SELECT 1 FROM admins WHERE usuario_id = ?'); $s->execute([$u['id']]); return (bool)$s->fetchColumn(); }
    catch (PDOException $e) { return false; }
}
/** Quien no administra recibe un 404, igual que si la página no existiera. */
function require_admin(): array {
    $u = current_user();
    if (!es_admin($u)) {
        http_response_code(404);
        exit('<!doctype html><html lang="es"><meta charset="utf-8"><title>No encontrado</title><p>Esta página no existe.</p>');
    }
    return $u;
}
/** El panel vuelve a pedir la contraseña si pasa un rato sin usarse: una sesión olvidada en un móvil no lo abre. */
function admin_confirmado(): bool {
    $max = max(5, (int)cfg('admin_sesion_min', 60)) * 60;
    if (max((int)($_SESSION['auth'] ?? 0), (int)($_SESSION['admin_visto'] ?? 0)) < time() - $max) return false;
    $_SESSION['admin_visto'] = time();
    return true;
}
function auditar(?int $admin, string $accion, string $objetivo = '', string $detalle = ''): void {
    db()->prepare('INSERT INTO admin_auditoria (admin_id, accion, objetivo, detalle, creado) VALUES (?, ?, ?, ?, ?)')
        ->execute([$admin, mb_substr($accion, 0, 40), mb_substr($objetivo, 0, 80), mb_substr($detalle, 0, 200), now()]);
    log_evento('admin', ['admin' => $admin, 'accion' => $accion]);
}

function admin_uno(string $sql, array $args = []): int { $s = db()->prepare($sql); $s->execute($args); return (int)$s->fetchColumn(); }
function admin_todo(string $sql, array $args = []): array { $s = db()->prepare($sql); $s->execute($args); return $s->fetchAll(); }
function admin_dia(int $hace): string { return date('Y-m-d', strtotime("-$hace days")); }
/** La misma regla que is_pro(), en SQL. */
function admin_sql_pro(): string {
    return "plan = 'pro' AND pro_bloqueo IS NULL AND (pro_hasta > ? OR (pro_hasta IS NULL AND (stripe_sub IS NULL OR stripe_sub = '')))";
}

function admin_resumen(): array {
    $total = admin_uno('SELECT COUNT(*) FROM usuarios');
    $pro = admin_uno('SELECT COUNT(*) FROM usuarios WHERE ' . admin_sql_pro(), [now()]);
    $activos = fn(int $dias) => admin_uno('SELECT COUNT(DISTINCT usuario_id) FROM actividad WHERE dia >= ?', [admin_dia($dias - 1)]);
    $antes = admin_uno('SELECT COUNT(DISTINCT usuario_id) FROM actividad WHERE dia BETWEEN ? AND ?', [admin_dia(13), admin_dia(7)]);
    $vuelven = admin_uno('SELECT COUNT(DISTINCT a.usuario_id) FROM actividad a WHERE a.dia BETWEEN ? AND ? AND EXISTS (SELECT 1 FROM actividad b WHERE b.usuario_id = a.usuario_id AND b.dia >= ?)', [admin_dia(13), admin_dia(7), admin_dia(6)]);
    $pct = fn(int $n, int $de) => $de ? number_format(100 * $n / $de, 1, ',', '.') . ' %' : 'sin datos';
    return [
        'registrados' => $total, 'nuevos30' => admin_uno('SELECT COUNT(*) FROM usuarios WHERE creado >= ?', [admin_dia(29) . ' 00:00:00']),
        'activos7' => $activos(7), 'activos30' => $activos(30), 'gratis' => $total - $pro, 'pro' => $pro, 'conversion' => $pct($pro, $total),
        'retencion' => $pct($vuelven, $antes), 'retencion_base' => $antes,
        'entrenan7' => admin_uno('SELECT COUNT(DISTINCT usuario_id) FROM entrenos WHERE actualizado >= ?', [admin_dia(6) . ' 00:00:00']),
    ];
}

function admin_estado_pagos(): array {
    $sus = "stripe_sub IS NOT NULL AND stripe_sub <> ''";
    return [
        'Suscripciones al día' => admin_uno("SELECT COUNT(*) FROM usuarios WHERE $sus AND stripe_estado IN ('active', 'trialing') AND pago_fallido_ts = 0"),
        'Con un cobro fallido' => admin_uno("SELECT COUNT(*) FROM usuarios WHERE pago_fallido_ts > 0 OR stripe_estado = 'past_due'"),
        'Cancelación programada' => admin_uno('SELECT COUNT(*) FROM usuarios WHERE stripe_cancela > 0'),
        'Canceladas' => admin_uno("SELECT COUNT(*) FROM usuarios WHERE stripe_estado = 'canceled'"),
        'Suspendidas por reembolso o disputa' => admin_uno('SELECT COUNT(*) FROM usuarios WHERE pro_bloqueo IS NOT NULL'),
        'Cobros repetidos por revisar' => admin_uno("SELECT COUNT(*) FROM stripe_duplicadas WHERE estado IN ('pendiente', 'revisar')"),
    ];
}
/** Importe en la unidad mínima de la moneda (céntimos, salvo las que no tienen). */
function admin_importe(int $n, string $moneda): string {
    $sin = in_array($moneda, ['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'], true);
    return number_format($sin ? $n : $n / 100, $sin ? 0 : 2, ',', '.') . ' ' . strtoupper($moneda);
}
function admin_ingresos(int $desde = 0): array {
    $r = [];
    foreach (admin_todo('SELECT moneda, tipo, SUM(importe) AS t FROM pagos WHERE creado >= ? GROUP BY moneda, tipo ORDER BY moneda', [$desde]) as $f) {
        $r[$f['moneda']] ??= ['cobro' => 0, 'devolucion' => 0];
        $r[$f['moneda']][$f['tipo']] = (int)$f['t'];
    }
    return $r;
}

/** Errores del registro de los últimos 7 días, agrupados por el punto del código. No se muestran mensajes. */
function admin_errores(): array {
    $r = []; $desde = strtotime('-7 days');
    foreach ([date('Y-m', $desde), date('Y-m')] as $mes) {
        $f = var_dir('log') . '/app-' . $mes . '.log';
        if (!is_file($f) || isset($visto[$f])) continue;
        $visto[$f] = true;
        $h = fopen($f, 'r'); if (!$h) continue;
        fseek($h, -min(filesize($f), 400000), SEEK_END);
        while (($linea = fgets($h)) !== false) {
            $x = json_decode($linea, true);
            if (!is_array($x) || ($x['e'] ?? '') !== 'error' || strtotime((string)($x['t'] ?? '')) < $desde) continue;
            $donde = (string)($x['en'] ?? explode(':', (string)($x['msg'] ?? ''))[0]);
            $donde = mb_substr(preg_replace('/[^a-z0-9_ .:\-]/i', '', $donde), 0, 40) ?: 'sin clasificar';
            $r[$donde] = ($r[$donde] ?? 0) + 1;
        }
        fclose($h);
    }
    arsort($r);
    return array_slice($r, 0, 15, true);
}

/** Qué está configurado, sin enseñar nunca el valor de una clave. */
function admin_configuracion(): array {
    $r = [];
    foreach (['stripe_secret', 'stripe_price', 'stripe_webhook_secret', 'anthropic_api_key', 'salud_token', 'alerta_correo', 'app_url', 'db_pass'] as $k)
        $r[$k] = (string)cfg($k, '') !== '' ? 'configurado' : 'sin configurar';
    $r['base de datos'] = es_mysql() ? 'MySQL' : 'SQLite';
    foreach (['free_monthly_routines' => 3, 'ia_activa' => true, 'ia_solo_pro' => true, 'ia_limite_dia' => 30, 'ia_limite_mes' => 300,
        'ia_presupuesto_usuario_mes' => null, 'ia_presupuesto_global_mes' => null, 'stripe_gracia_dias' => 7, 'moneda' => 'USD', 'plan_pro_precio' => null] as $k => $def) {
        $v = cfg($k, $def);
        $r[$k] = $v === null || $v === '' ? 'sin fijar' : (is_bool($v) ? ($v ? 'sí' : 'no') : (is_scalar($v) ? (string)$v : 'configurado'));
    }
    return $r;
}
