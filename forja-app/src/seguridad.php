<?php
declare(strict_types=1);
// Cabeceras, sesión, transacciones y límite de intentos.

function es_https(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https'
        || str_starts_with((string)cfg('app_url', ''), 'https://');
}

function csp_nonce(): string { static $n = null; return $n ??= base64_encode(random_bytes(16)); }

function cabeceras_seguridad(): void {
    if (PHP_SAPI === 'cli' || headers_sent()) return;
    header_remove('X-Powered-By');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('Cross-Origin-Opener-Policy: same-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()');
    if (es_https()) header('Strict-Transport-Security: max-age=31536000');
    header("Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-" . csp_nonce() . "'; "
        . "style-src 'self' 'unsafe-inline'; font-src 'self'; "
        . "img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
        . "form-action 'self' https://checkout.stripe.com https://billing.stripe.com");
}

function iniciar_sesion(): void {
    if (PHP_SAPI === 'cli' || session_status() === PHP_SESSION_ACTIVE) return;
    $vida = 60 * 60 * 24 * 30;
    ini_set('session.use_strict_mode', '1');          // no aceptar identificadores inventados
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string)$vida); // que dure lo mismo que la cookie (el valor por defecto son 24 min)
    $dir = var_dir('sessions');
    if (is_dir($dir) && is_writable($dir)) { ini_set('session.save_path', $dir); ini_set('session.gc_probability', '1'); ini_set('session.gc_divisor', '100'); }
    session_set_cookie_params(['lifetime' => $vida, 'path' => '/', 'secure' => es_https(), 'httponly' => true, 'samesite' => 'Lax']);
    session_name('forja_sid');
    session_start();
}

function es_mysql(): bool { return db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql'; }
function for_update(): string { return es_mysql() ? ' FOR UPDATE' : ''; }

/** Ejecuta $fn dentro de una transacción (en SQLite, con bloqueo de escritura desde el inicio). */
function db_tx(callable $fn) {
    $pdo = db();
    if (es_mysql()) $pdo->beginTransaction(); else $pdo->exec('BEGIN IMMEDIATE');
    try {
        $r = $fn($pdo);
        if (es_mysql()) $pdo->commit(); else $pdo->exec('COMMIT');
        return $r;
    } catch (Throwable $e) {
        if (es_mysql()) { if ($pdo->inTransaction()) $pdo->rollBack(); } else $pdo->exec('ROLLBACK');
        throw $e;
    }
}

function ip_cliente(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? '?'); }
function limite_clave(string $cubo, string $id): string { return hash('sha256', $cubo . '|' . strtolower($id)); }

/** Suma un intento y devuelve cuántos van en la ventana actual. Atómico. */
function limite_sumar(string $cubo, string $id, int $segundos): int {
    $k = limite_clave($cubo, $id); $ahora = time(); $fin = $ahora + $segundos;
    return db_tx(function (PDO $pdo) use ($k, $ahora, $fin): int {
        $sql = es_mysql()
            ? 'INSERT INTO intentos (clave, n, expira) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE n = IF(expira <= ?, 1, n + 1), expira = IF(expira <= ?, ?, expira)'
            : 'INSERT INTO intentos (clave, n, expira) VALUES (?, 1, ?) ON CONFLICT(clave) DO UPDATE SET n = CASE WHEN expira <= ? THEN 1 ELSE n + 1 END, expira = CASE WHEN expira <= ? THEN ? ELSE expira END';
        $pdo->prepare($sql)->execute([$k, $fin, $ahora, $ahora, $fin]);
        $s = $pdo->prepare('SELECT n FROM intentos WHERE clave = ?'); $s->execute([$k]);
        if (random_int(1, 100) === 1) $pdo->prepare('DELETE FROM intentos WHERE expira <= ?')->execute([$ahora]);
        return (int)$s->fetchColumn();
    });
}
function limite_borrar(string $cubo, string $id): void { db()->prepare('DELETE FROM intentos WHERE clave = ?')->execute([limite_clave($cubo, $id)]); }

/** Campo de formulario como texto (si llega una lista u otra cosa, devuelve ''). */
function post_str(string $k, int $max = 200): string {
    $v = $_POST[$k] ?? '';
    return is_string($v) && strlen($v) <= $max * 4 ? $v : '';
}
const PASS_MAX = 72; // bcrypt ignora lo que pase de 72 bytes
function error_password(string $p): string {
    if (strlen($p) < 8) return 'La contraseña debe tener al menos 8 caracteres.';
    if (strlen($p) > PASS_MAX) return 'La contraseña es demasiado larga (máximo 72 caracteres).';
    return '';
}
function marca_password(string $hash): string { return substr(hash('sha256', $hash), 0, 24); }
