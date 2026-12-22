<?php
declare(strict_types=1);
// Confirmación del correo. Sin confirmar se puede usar el plan gratis; pagar y el coach IA exigen confirmar.
// Estados: 'pendiente', 'verificado' y 'previo' (cuentas anteriores: no se dan por verificadas, pero no se restringen).

const VERIF_HORAS = 24;

function verificacion_activa(): bool { return (bool)cfg('verificar_correo', true); }
function correo_confirmado(array $u): bool { return !verificacion_activa() || ($u['email_estado'] ?? 'previo') !== 'pendiente'; }

/** Envía un enlace nuevo (anula los anteriores). Devuelve 'enviado', 'limite' o 'error'. */
function enviar_verificacion(int $uid, string $email, string $nombre): string {
    $base = rtrim((string)cfg('app_url', ''), '/');
    if (!preg_match('#^https?://#', $base)) { alerta('config', 'Falta app_url en config.php: no se envían correos de confirmación'); return 'error'; }
    $ok = limite_sumar('verif-ip', ip_cliente(), 3600) <= 10;
    if (limite_sumar('verif', (string)$uid, 3600) > 3 || !$ok) return 'limite';
    $token = bin2hex(random_bytes(32));
    db()->prepare('DELETE FROM verif_tokens WHERE usuario_id = ? OR expira <= ?')->execute([$uid, now()]);
    db()->prepare('INSERT INTO verif_tokens (usuario_id, token_hash, expira) VALUES (?, ?, ?)')
        ->execute([$uid, hash('sha256', $token), date('Y-m-d H:i:s', time() + VERIF_HORAS * 3600)]);
    require_once __DIR__ . '/correo.php';
    $cuerpo = "Hola $nombre,\n\nConfirma tu correo abriendo este enlace (vale " . VERIF_HORAS . " horas):\n$base/verificar.php?t=$token\n\nSi no creaste una cuenta, ignora este correo.";
    if (!enviar_correo($email, 'Confirma tu correo', $cuerpo)) { alerta('correo_fallido', 'No se pudo enviar un correo de confirmación'); return 'error'; }
    alerta_resolver('correo_fallido');
    log_evento('verificacion_enviada', ['usuario' => $uid]);
    return 'enviado';
}

/** Confirma la cuenta $uid con un token propio, vigente y sin usar. */
function verificar_token(string $token, int $uid): bool {
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) return false;
    return db_tx(function (PDO $pdo) use ($token, $uid): bool {
        $s = $pdo->prepare('UPDATE verif_tokens SET usado = 1 WHERE token_hash = ? AND usuario_id = ? AND usado = 0 AND expira > ?');
        $s->execute([hash('sha256', $token), $uid, now()]);
        if ($s->rowCount() !== 1) return false;
        marcar_verificado($pdo, $uid);
        return true;
    });
}
function marcar_verificado(PDO $pdo, int $uid): void {
    $pdo->prepare("UPDATE usuarios SET email_estado = 'verificado', verificado_en = ? WHERE id = ? AND email_estado <> 'verificado'")->execute([now(), $uid]);
}

/** Aviso para las páginas con sesión. */
function aviso_verificacion(array $u): string {
    return correo_confirmado($u) ? '' : '<div class="alert" role="status">Confirma tu correo para poder pagar y usar el coach IA. <a href="verificar.php">Reenviar enlace</a></div>';
}
