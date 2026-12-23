<?php
declare(strict_types=1);
// Control de consumo de la IA. Toda consulta pasa por ia_consultar(): reserva en una transacción → proveedor → cierre.
// Así ningún límite depende de lo que diga el navegador ni se salta con peticiones simultáneas.

require_once __DIR__ . '/ia_proveedor.php';
require_once __DIR__ . '/ia_coste.php';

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
    'rechazo'    => 'El coach IA no puede responder a esa consulta.',
    'ya_enviada' => 'Ese envío ya se procesó y no se vuelve a cobrar. Envíalo como una consulta nueva.',
    'presupuesto'=> 'Se alcanzó el presupuesto del coach IA de este mes.',
    'sin_tarifa' => 'El coach IA no está disponible en este momento.',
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

/** Límites de consultas de una cuenta: los de config.php salvo que el panel haya fijado otros. */
function ia_cuota(PDO $pdo, int $uid): array {
    $s = $pdo->prepare('SELECT ia_dia, ia_mes FROM cuotas WHERE usuario_id = ?'); $s->execute([$uid]);
    $f = $s->fetch(PDO::FETCH_ASSOC) ?: [];
    return ['dia' => (int)($f['ia_dia'] ?? cfg('ia_limite_dia', 30)), 'mes' => (int)($f['ia_mes'] ?? cfg('ia_limite_mes', 300))];
}

/** Consultas, tokens y dinero (en millonésimas) que cuentan desde $desde. $uid null = toda la web. */
function ia_gastado(PDO $pdo, ?int $uid, int $desde, string $tipo = ''): array {
    $sql = "SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN estado = 'reservada' THEN tokens_reservados ELSE tokens_entrada + tokens_salida END), 0) AS t,
            COALESCE(SUM(CASE WHEN estado = 'reservada' THEN coste_reservado ELSE coste END), 0) AS c
            FROM ia_consumo WHERE creado >= ? AND estado <> 'fallida'";   // una fallida no la cobró el proveedor
    $args = [$desde];
    if ($uid !== null) { $sql .= ' AND usuario_id = ?'; $args[] = $uid; }
    if ($tipo !== '') { $sql .= ' AND tipo = ?'; $args[] = $tipo; }
    $s = $pdo->prepare($sql); $s->execute($args); $f = $s->fetch(PDO::FETCH_ASSOC);
    return ['n' => (int)$f['n'], 'tokens' => (int)$f['t'], 'coste' => (int)$f['c']];
}

/** Una reserva nunca caduca antes de que la llamada más larga posible haya terminado. */
function ia_vida_reserva(): int { return max((int)cfg('ia_reserva_segundos', 300), (int)cfg('ia_timeout', 90) + 60); }

/** Las reservas cuyo proceso murió dejan de bloquear, pero cuentan: el proveedor pudo cobrarlas. */
function ia_caducar(PDO $pdo, int $ahora): void {
    $pdo->prepare("UPDATE ia_consumo SET estado = 'caducada', certeza = 'desconocido', tokens_salida = tokens_reservados, coste = coste_reservado WHERE estado = 'reservada' AND expira <= ?")->execute([$ahora]);
}

/**
 * Aparta cupo antes de llamar al proveedor. $peor: [tokens de entrada estimados, máximo de salida].
 * Devuelve ['estado' => 'nueva', 'id'] | ['estado' => 'repetida', 'respuesta'] | ['estado' => 'no', 'motivo'].
 */
function ia_reservar(int $uid, string $tipo, string $clave, string $huella, int $estimados, array $peor): array {
    if (ia_apagada()) return ['estado' => 'no', 'motivo' => 'apagada'];
    try { db()->prepare("INSERT INTO sistema (clave, valor, actualizado) VALUES ('ia_candado', '1', ?)")->execute([now()]); }
    catch (PDOException $e) { /* ya existe */ }
    $alertar = null;
    $res = db_tx(function (PDO $pdo) use ($uid, $tipo, $clave, $huella, $estimados, $peor, &$alertar): array {
        // Una sola reserva a la vez en toda la web: es corta y hace exactos los límites globales y por persona
        $s = $pdo->prepare("SELECT valor FROM sistema WHERE clave = 'ia_candado'" . for_update()); $s->execute();
        $ahora = time(); $no = fn(string $m) => ['estado' => 'no', 'motivo' => $m];
        ia_purgar_respuestas($pdo, $ahora);
        ia_caducar($pdo, $ahora);

        $s = $pdo->prepare('SELECT * FROM ia_consumo WHERE usuario_id = ? AND clave = ?'); $s->execute([$uid, $clave]);
        if ($previa = $s->fetch(PDO::FETCH_ASSOC)) {
            if (!hash_equals((string)$previa['huella'], $huella)) return $no('conflicto');
            if ($previa['estado'] === 'hecha' && $previa['respuesta'] !== null) return ['estado' => 'repetida', 'respuesta' => json_decode($previa['respuesta'], true)];
            if ($previa['estado'] === 'reservada') return $no('en_curso');
            if ($previa['estado'] === 'rechazada') return $no($previa['error'] === 'refusal' ? 'rechazo' : 'rechazada');   // repetirla volvería a cobrarse
            if ($previa['estado'] !== 'fallida') return $no('ya_enviada');   // caducada o respuesta ya borrada: pudo cobrarse
            // fallida: no se cobró; se conserva en el registro y se intenta de nuevo
            $pdo->prepare('UPDATE ia_consumo SET clave = ? WHERE id = ?')->execute([substr($clave, 0, 64) . '#' . $previa['id'], $previa['id']]);
        }
        $dia = strtotime('today'); $mes = strtotime(date('Y-m-01 00:00:00'));
        $cuota = ia_cuota($pdo, $uid);
        if (ia_gastado($pdo, $uid, $dia)['n'] >= $cuota['dia']) return $no('limite_dia');
        if ($tipo === 'rutina' && ia_gastado($pdo, $uid, $dia, 'rutina')['n'] >= (int)cfg('ia_max_por_dia', 10)) return $no('limite_dia');
        $m = ia_gastado($pdo, $uid, $mes);
        if ($m['n'] >= $cuota['mes'] || $m['tokens'] + $estimados > (int)cfg('ia_tokens_mes', 600000)) return $no('limite_mes');
        if (ia_gastado($pdo, null, $dia)['n'] >= (int)cfg('ia_global_dia', 1000)) return $no('limite_dia');
        $g = ia_gastado($pdo, null, $mes);
        if ($g['tokens'] + $estimados > (int)cfg('ia_global_tokens_mes', 20000000)) return $no('limite_mes');

        // Dinero: se aparta el peor caso y, al cerrar, se cambia por lo real
        $modelo = (string)cfg('anthropic_model', 'claude-opus-5-5');
        $tarifa = ia_tarifa($modelo);
        $tope = ia_presupuesto('ia_presupuesto_usuario_mes'); $topeGlobal = ia_presupuesto('ia_presupuesto_global_mes');
        if ($tarifa === null && ($tope !== null || $topeGlobal !== null)) {
            $alertar = ['ia_sin_tarifa', 'Hay presupuesto de IA pero no hay tarifa en config.php para el modelo ' . $modelo . ': no se llama.'];
            return $no('sin_tarifa');   // sin saber cuánto cuesta no se puede respetar un presupuesto
        }
        $reservado = ia_coste($tarifa, $peor[0], $peor[1]);
        if ($tope !== null && $m['coste'] + $reservado > $tope) return $no('presupuesto');
        if ($topeGlobal !== null && $g['coste'] + $reservado > $topeGlobal) {
            $alertar = ['ia_presupuesto', 'Se alcanzó el presupuesto global de IA de este mes.'];
            return $no('presupuesto');
        }

        $marcha = function (?int $de) use ($pdo): int {
            $s = $pdo->prepare("SELECT COUNT(*) FROM ia_consumo WHERE estado = 'reservada'" . ($de !== null ? ' AND usuario_id = ?' : '')); $s->execute($de !== null ? [$de] : []);
            return (int)$s->fetchColumn();
        };
        if ($marcha($uid) >= (int)cfg('ia_concurrentes', 1)) return $no('ocupado');
        if ($marcha(null) >= (int)cfg('ia_concurrentes_global', 5)) return $no('saturada');
        $pdo->prepare("INSERT INTO ia_consumo (usuario_id, clave, tipo, huella, estado, modelo, tokens_reservados, coste_reservado, certeza, creado, expira) VALUES (?, ?, ?, ?, 'reservada', ?, ?, ?, 'estimado', ?, ?)")
            ->execute([$uid, $clave, $tipo, $huella, substr($modelo, 0, 60), $estimados, $reservado, $ahora, $ahora + ia_vida_reserva()]);
        return ['estado' => 'nueva', 'id' => (int)$pdo->lastInsertId()];
    });
    if ($alertar) { require_once __DIR__ . '/alertas.php'; alerta($alertar[0], $alertar[1]); }
    return $res;
}

/** Cierra una reserva con lo que de verdad pasó (aunque entretanto se hubiera dado por caducada). */
function ia_cerrar(int $id, string $estado, array $r, $respuesta = null): void {
    $s = db()->prepare('SELECT modelo, coste_reservado FROM ia_consumo WHERE id = ?'); $s->execute([$id]);
    $f = $s->fetch(PDO::FETCH_ASSOC) ?: ['modelo' => '', 'coste_reservado' => null];
    $certeza = (string)($r['certeza'] ?? 'desconocido');
    $tarifa = ia_tarifa((string)($r['modelo'] ?? '')) ?? ia_tarifa((string)$f['modelo']);
    $coste = match ($certeza) {
        'sin_cobro' => 0,
        'confirmado' => ia_coste($tarifa, (int)($r['entrada'] ?? 0), (int)($r['salida'] ?? 0)),
        default => $f['coste_reservado'] === null ? null : (int)$f['coste_reservado'],   // no se sabe: se cuenta el peor caso
    };
    db()->prepare('UPDATE ia_consumo SET estado = ?, error = ?, modelo = ?, tokens_entrada = ?, tokens_salida = ?, coste = ?, certeza = ?, respuesta = ? WHERE id = ?')
        ->execute([$estado, substr((string)($r['error'] ?? ''), 0, 40), substr((string)($r['modelo'] ?? ''), 0, 60), (int)($r['entrada'] ?? 0), (int)($r['salida'] ?? 0),
            $coste, $certeza, $respuesta === null ? null : json_encode($respuesta, JSON_UNESCAPED_UNICODE), $id]);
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
    $entrada = (int)(strlen((string)json_encode($peticion)) / 3) + 1000;   // por lo alto: ~3 caracteres por token
    $estimados = (int)cfg('ia_tokens_estimados', $entrada + 3000);
    $res = ia_reservar($uid, $tipo, $clave, $huella, $estimados, [$entrada, (int)($peticion['max_tokens'] ?? 16000)]);
    if ($res['estado'] === 'repetida') return ['ok' => true, 'datos' => $res['respuesta'], 'repetida' => true];
    if ($res['estado'] !== 'nueva') return ['ok' => false, 'motivo' => $res['motivo']];
    @set_time_limit((int)cfg('ia_timeout', 90) + 60);
    ignore_user_abort(true);   // si el navegador se va, la reserva se cierra igual
    $r = ia_llamar($peticion, $estimados);
    $datos = null;
    if ($r['estado'] === 'ok') {
        try { $datos = $validar($r['datos']); } catch (Throwable $e) { $datos = null; error_log('RIR IA: respuesta no válida: ' . $e->getMessage()); }
        if ($datos === null) { $r['estado'] = 'rechazada'; $r['error'] = 'invalida'; }
    }
    if ($r['estado'] !== 'ok') {
        ia_cerrar($res['id'], $r['estado'], $r); log_evento('ia_fallo', ['usuario' => $uid, 'tipo' => $tipo, 'error' => $r['error'] ?? '']);
        return ['ok' => false, 'motivo' => ($r['error'] ?? '') === 'refusal' ? 'rechazo' : 'error'];
    }
    ia_cerrar($res['id'], 'hecha', $r, $datos);
    return ['ok' => true, 'datos' => $datos, 'repetida' => false];
}
