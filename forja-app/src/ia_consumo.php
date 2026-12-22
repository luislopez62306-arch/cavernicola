<?php
declare(strict_types=1);
// Control de consumo de la IA. Toda consulta pasa por ia_consultar(): reserva en una transacción → proveedor → cierre.
// Así ningún límite depende de lo que diga el navegador ni se salta con peticiones simultáneas.

require_once __DIR__ . '/ia_proveedor.php';

const IA_MENSAJES = [
    'apagada'    => 'El coach IA está desactivado temporalmente.',
    'limite_dia' => 'Llegaste al límite de hoy del coach IA.',
    'limite_mes' => 'Llegaste al límite de este mes del coach IA.',
    'ocupado'    => 'Ya tienes una consulta en marcha; espera a que termine.',
    'en_curso'   => 'Esta misma consulta sigue en marcha. Recarga en un momento para ver la respuesta.',
    'conflicto'  => 'Ese envío ya se usó con otros datos. Recarga la página y vuelve a intentarlo.',
    'intentos'   => 'Demasiados intentos seguidos. Espera un rato antes de volver a probar.',
    'saturada'   => 'El coach IA está ocupado ahora mismo. Prueba en un minuto.',
    'error'      => 'El coach IA no pudo responder esta vez.',
    'rechazada'  => 'El coach IA no pudo responder esta vez.',
];
function ia_mensaje(string $motivo): string { return IA_MENSAJES[$motivo] ?? IA_MENSAJES['error']; }

/** Interruptor global: config.php (ia_activa => false) o `php bin/ia.php apagar`, sin tocar archivos. */
function ia_apagada(): bool {
    if (cfg('ia_activa', true) === false) return true;
    try {
        $s = db()->prepare("SELECT valor FROM sistema WHERE clave = 'ia_apagada'"); $s->execute();
        return $s->fetchColumn() === '1';
    } catch (PDOException $e) { return true; }   // sin la tabla (falta migrar) no se gasta nada
}
/** Las respuestas solo sirven para no cobrar dos veces un reenvío: a las 24 horas se borran, de cualquiera. */
function ia_purgar_respuestas(PDO $pdo, ?int $ahora = null): void {
    $pdo->prepare('UPDATE ia_consumo SET respuesta = NULL WHERE creado < ? AND respuesta IS NOT NULL')->execute([($ahora ?? time()) - 86400]);
}
function ia_interruptor(bool $apagar): void {
    db_tx(function (PDO $pdo) use ($apagar): void {
        $pdo->prepare("DELETE FROM sistema WHERE clave = 'ia_apagada'")->execute();
        $pdo->prepare("INSERT INTO sistema (clave, valor, actualizado) VALUES ('ia_apagada', ?, ?)")->execute([$apagar ? '1' : '0', now()]);
    });
}

/** Consultas y tokens que cuentan desde $desde. $uid null = toda la web. */
function ia_gastado(PDO $pdo, ?int $uid, int $desde, string $tipo = ''): array {
    $sql = "SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN estado = 'reservada' THEN tokens_reservados ELSE tokens_entrada + tokens_salida END), 0) AS t
            FROM ia_consumo WHERE creado >= ? AND estado <> 'fallida'";   // una fallida no la cobró el proveedor
    $args = [$desde];
    if ($uid !== null) { $sql .= ' AND usuario_id = ?'; $args[] = $uid; }
    if ($tipo !== '') { $sql .= ' AND tipo = ?'; $args[] = $tipo; }
    $s = $pdo->prepare($sql); $s->execute($args); $f = $s->fetch(PDO::FETCH_ASSOC);
    return ['n' => (int)$f['n'], 'tokens' => (int)$f['t']];
}

/**
 * Aparta cupo antes de llamar al proveedor.
 * Devuelve ['estado' => 'nueva', 'id'] | ['estado' => 'repetida', 'respuesta'] | ['estado' => 'no', 'motivo'].
 */
function ia_reservar(int $uid, string $tipo, string $clave, string $huella, int $estimados): array {
    if (ia_apagada()) return ['estado' => 'no', 'motivo' => 'apagada'];
    try { db()->prepare("INSERT INTO sistema (clave, valor, actualizado) VALUES ('ia_candado', '1', ?)")->execute([now()]); }
    catch (PDOException $e) { /* ya existe */ }
    return db_tx(function (PDO $pdo) use ($uid, $tipo, $clave, $huella, $estimados): array {
        // Una sola reserva a la vez en toda la web: es corta y hace exactos los límites globales y por persona
        $s = $pdo->prepare("SELECT valor FROM sistema WHERE clave = 'ia_candado'" . for_update()); $s->execute();
        $ahora = time(); $no = fn(string $m) => ['estado' => 'no', 'motivo' => $m];
        ia_purgar_respuestas($pdo, $ahora);
        // Reservas cuyo proceso murió: cuentan (el proveedor pudo cobrarlas) pero dejan de bloquear
        $pdo->prepare("UPDATE ia_consumo SET estado = 'caducada', tokens_salida = tokens_reservados WHERE estado = 'reservada' AND expira <= ?")->execute([$ahora]);

        $s = $pdo->prepare('SELECT * FROM ia_consumo WHERE usuario_id = ? AND clave = ?'); $s->execute([$uid, $clave]);
        if ($previa = $s->fetch(PDO::FETCH_ASSOC)) {
            if (!hash_equals((string)$previa['huella'], $huella)) return $no('conflicto');
            if ($previa['estado'] === 'hecha' && $previa['respuesta'] !== null) return ['estado' => 'repetida', 'respuesta' => json_decode($previa['respuesta'], true)];
            if ($previa['estado'] === 'reservada') return $no('en_curso');
            if ($previa['estado'] === 'rechazada') return $no('rechazada');   // repetirla volvería a cobrarse
            // fallida, caducada o respuesta ya purgada: se conserva en el registro y se intenta de nuevo
            $pdo->prepare('UPDATE ia_consumo SET clave = ? WHERE id = ?')->execute([substr($clave, 0, 64) . '#' . $previa['id'], $previa['id']]);
        }
        $dia = strtotime('today'); $mes = strtotime(date('Y-m-01 00:00:00'));
        if (ia_gastado($pdo, $uid, $dia)['n'] >= (int)cfg('ia_limite_dia', 30)) return $no('limite_dia');
        if ($tipo === 'rutina' && ia_gastado($pdo, $uid, $dia, 'rutina')['n'] >= (int)cfg('ia_max_por_dia', 10)) return $no('limite_dia');
        $m = ia_gastado($pdo, $uid, $mes);
        if ($m['n'] >= (int)cfg('ia_limite_mes', 300) || $m['tokens'] + $estimados > (int)cfg('ia_tokens_mes', 600000)) return $no('limite_mes');
        if (ia_gastado($pdo, null, $dia)['n'] >= (int)cfg('ia_global_dia', 1000)) return $no('limite_dia');
        if (ia_gastado($pdo, null, $mes)['tokens'] + $estimados > (int)cfg('ia_global_tokens_mes', 20000000)) return $no('limite_mes');
        $marcha = function (?int $de) use ($pdo): int {
            $s = $pdo->prepare("SELECT COUNT(*) FROM ia_consumo WHERE estado = 'reservada'" . ($de !== null ? ' AND usuario_id = ?' : '')); $s->execute($de !== null ? [$de] : []);
            return (int)$s->fetchColumn();
        };
        if ($marcha($uid) >= (int)cfg('ia_concurrentes', 1)) return $no('ocupado');
        if ($marcha(null) >= (int)cfg('ia_concurrentes_global', 5)) return $no('saturada');
        $pdo->prepare("INSERT INTO ia_consumo (usuario_id, clave, tipo, huella, estado, tokens_reservados, creado, expira) VALUES (?, ?, ?, ?, 'reservada', ?, ?, ?)")
            ->execute([$uid, $clave, $tipo, $huella, $estimados, $ahora, $ahora + (int)cfg('ia_reserva_segundos', 300)]);
        return ['estado' => 'nueva', 'id' => (int)$pdo->lastInsertId()];
    });
}

/** Cierra una reserva con lo que de verdad pasó. */
function ia_cerrar(int $id, string $estado, array $r, $respuesta = null): void {
    db()->prepare('UPDATE ia_consumo SET estado = ?, error = ?, modelo = ?, tokens_entrada = ?, tokens_salida = ?, respuesta = ? WHERE id = ?')
        ->execute([$estado, substr((string)($r['error'] ?? ''), 0, 40), substr((string)($r['modelo'] ?? ''), 0, 60), (int)($r['entrada'] ?? 0), (int)($r['salida'] ?? 0),
            $respuesta === null ? null : json_encode($respuesta, JSON_UNESCAPED_UNICODE), $id]);
}

/** La clave la manda el navegador para no cobrar dos veces el mismo envío; si no sirve, se inventa una. */
function ia_clave($v): string { return is_string($v) && preg_match('/^[A-Za-z0-9-]{8,64}$/', $v) ? $v : bin2hex(random_bytes(16)); }

/**
 * Única puerta a la IA. $validar($datos) devuelve los datos limpios o null si no sirven.
 * Devuelve ['ok' => true, 'datos', 'repetida'] o ['ok' => false, 'motivo'].
 * $partes identifica el envío (para la idempotencia) sin incluir el contexto, que cambia entre reintentos.
 */
function ia_consultar(int $uid, string $tipo, string $clave, array $partes, array $peticion, callable $validar): array {
    if (limite_sumar('ia-intento', (string)$uid, 3600) > (int)cfg('ia_intentos_hora', 60)) return ['ok' => false, 'motivo' => 'intentos'];
    $huella = hash('sha256', $tipo . '|' . json_encode($partes));
    $estimados = (int)cfg('ia_tokens_estimados', (int)(strlen((string)json_encode($peticion)) / 3) + 4000);
    $res = ia_reservar($uid, $tipo, $clave, $huella, $estimados);
    if ($res['estado'] === 'repetida') return ['ok' => true, 'datos' => $res['respuesta'], 'repetida' => true];
    if ($res['estado'] !== 'nueva') return ['ok' => false, 'motivo' => $res['motivo']];
    @set_time_limit((int)cfg('ia_timeout', 90) * ((int)cfg('ia_reintentos', 1) + 1) + 30);
    ignore_user_abort(true);   // si el navegador se va, la reserva se cierra igual
    $r = ia_llamar($peticion, $estimados);
    $datos = null;
    if ($r['estado'] === 'ok') {
        try { $datos = $validar($r['datos']); } catch (Throwable $e) { $datos = null; error_log('RIR IA: respuesta no válida: ' . $e->getMessage()); }
        if ($datos === null) { $r['estado'] = 'rechazada'; $r['error'] = 'invalida'; }
    }
    if ($r['estado'] !== 'ok') { ia_cerrar($res['id'], $r['estado'], $r); log_evento('ia_fallo', ['usuario' => $uid, 'tipo' => $tipo, 'error' => $r['error'] ?? '']); return ['ok' => false, 'motivo' => 'error']; }
    ia_cerrar($res['id'], 'hecha', $r, $datos);
    return ['ok' => true, 'datos' => $datos, 'repetida' => false];
}
