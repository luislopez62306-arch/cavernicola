<?php
declare(strict_types=1);

$cfgFile = __DIR__ . '/../config.php';
if (!is_file($cfgFile)) {
    http_response_code(500);
    exit('Falta config.php. Copia config.example.php como config.php y llena tus datos.');
}
$CONFIG = require $cfgFile;

function cfg(string $k, $default = null) { global $CONFIG; return $CONFIG[$k] ?? $default; }

require __DIR__ . '/log.php';
require __DIR__ . '/seguridad.php';
require __DIR__ . '/alertas.php';
require __DIR__ . '/verificacion.php';
require __DIR__ . '/consentimiento.php';
require __DIR__ . '/dispositivo.php';
instalar_manejador_errores();
cabeceras_seguridad();
if (!defined('SIN_SESION')) iniciar_sesion();

/** La base no responde: se contesta 503 (es temporal) en vez de 500. */
class BaseCaida extends PDOException {}

function db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        try {
            $pdo = new PDO(cfg('db_dsn'), cfg('db_user'), cfg('db_pass'), [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
        } catch (PDOException $e) { throw new BaseCaida('Sin conexión con la base de datos: ' . $e->getMessage()); }
    }
    return $pdo;
}

function e($s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function now(): string { return date('Y-m-d H:i:s'); }
function redirect(string $to): never { header('Location: ' . $to); exit; }

function csrf_token(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function csrf_field(): string { return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">'; }
function csrf_check($t): void {
    if (!is_string($t) || $t === '' || !hash_equals(csrf_token(), $t)) { http_response_code(400); exit('Sesión vencida. Vuelve a cargar la página.'); }
}

function current_user(): ?array {
    static $u = false;
    if ($u !== false) return $u;
    $u = null;
    if (!empty($_SESSION['uid'])) {
        $st = db()->prepare('SELECT id, email, nombre, password_hash, plan, pro_hasta, stripe_customer, stripe_sub, stripe_estado, email_estado, verificado_en, pro_bloqueo, stripe_cancela, pago_fallido_ts, creado FROM usuarios WHERE id = ?');
        $st->execute([$_SESSION['uid']]);
        $row = $st->fetch() ?: null;
        // Si la contraseña cambió (aquí o en otro dispositivo), la sesión deja de valer
        if ($row && hash_equals(marca_password($row['password_hash']), (string)($_SESSION['pv'] ?? ''))) {
            unset($row['password_hash']);
            $u = $row;
            actividad_anotar((int)$u['id']);
        } else {
            unset($_SESSION['uid'], $_SESSION['pv']);
        }
    }
    return $u;
}
/** Un apunte por cuenta y día para las métricas de uso: solo el identificador y la fecha. */
function actividad_anotar(int $uid): void {
    $hoy = date('Y-m-d');
    if (($_SESSION['act'] ?? '') === $uid . ' ' . $hoy) return;
    try {
        db()->prepare((es_mysql() ? 'INSERT IGNORE' : 'INSERT OR IGNORE') . ' INTO actividad (usuario_id, dia) VALUES (?, ?)')->execute([$uid, $hoy]);
        $_SESSION['act'] = $uid . ' ' . $hoy;
    } catch (PDOException $e) { /* falta migrar: la app sigue */ }
}
function pago_fallido(array $u): bool { return !empty($u['pago_fallido_ts']) || ($u['stripe_estado'] ?? '') === 'past_due'; }
function require_login(): array {
    $u = current_user();
    if (!$u) redirect('entrar.php');
    return $u;
}
function is_pro(array $u): bool {
    if ($u['plan'] !== 'pro' || !empty($u['pro_bloqueo'])) return false;   // bloqueo: reembolso o disputa
    if (!empty($u['pro_hasta'])) return strtotime($u['pro_hasta']) > time();
    return empty($u['stripe_sub']);   // sin fecha de fin solo vale un Pro puesto a mano, nunca uno de Stripe
}
function login_user(int $id): void {
    // Mismo usuario (cambio de contraseña): se conserva el token para no dejar otras pestañas sin poder guardar
    $csrf = (int)($_SESSION['uid'] ?? 0) === $id ? ($_SESSION['csrf'] ?? null) : null;
    session_regenerate_id(true);
    $st = db()->prepare('SELECT password_hash FROM usuarios WHERE id = ?');
    $st->execute([$id]);
    $_SESSION = ['uid' => $id, 'pv' => marca_password((string)$st->fetchColumn()), 'auth' => time()];   // auth: cuándo escribió su contraseña
    if ($csrf) $_SESSION['csrf'] = $csrf;
    dispositivo_marcar($id);
}
function cerrar_sesion(): void {
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Lax']);
    session_destroy();
}

/** Ejecuta algo lento después de responder (en LiteSpeed y PHP-FPM), para que el tiempo de respuesta no delate qué se hizo. */
function al_terminar(callable $fn): void {
    register_shutdown_function(function () use ($fn): void {
        if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
        if (function_exists('litespeed_finish_request')) litespeed_finish_request(); elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        try { $fn(); } catch (Throwable $e) { log_evento('error', ['tipo' => get_class($e), 'msg' => mb_substr($e->getMessage(), 0, 300), 'en' => basename($e->getFile()) . ':' . $e->getLine()]); }
    });
}

function json_out($data, int $code = 200): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function plan_data(): array {
    static $p = null;
    return $p ??= json_decode(file_get_contents(__DIR__ . '/../data/plan.json'), true);
}

function routines_this_month(int $uid): int {
    $st = db()->prepare('SELECT COUNT(*) FROM rutinas WHERE usuario_id = ? AND creado >= ?');
    $st->execute([$uid, date('Y-m-01 00:00:00')]);
    return (int)$st->fetchColumn();
}
function can_generate(array $u): bool {
    $lim = (int)cfg('free_monthly_routines', 3);
    return is_pro($u) || $lim === 0 || routines_this_month((int)$u['id']) < $lim;
}
/** Aparta un hueco del límite mensual antes de generar (atómico). Devuelve el id de la fila, o null si no queda cupo. */
function reservar_rutina(array $u): ?int {
    return db_tx(function (PDO $pdo) use ($u): ?int {
        $s = $pdo->prepare('SELECT id FROM usuarios WHERE id = ?' . for_update()); $s->execute([$u['id']]);
        if (!can_generate($u)) return null;
        $pdo->prepare("INSERT INTO rutinas (usuario_id, origen, parametros, datos, creado) VALUES (?, 'reserva', '{}', '{}', ?)")->execute([$u['id'], now()]);
        return (int)$pdo->lastInsertId();
    });
}
function ia_available(?array $u = null): bool {
    if (!cfg('anthropic_api_key') || !is_file(__DIR__ . '/../vendor/autoload.php')) return false;
    if ($u && cfg('ia_solo_pro', true) && !is_pro($u)) return false;   // Pro salvo que se abra a propósito
    if ($u && !correo_confirmado($u)) return false;
    require_once __DIR__ . '/ia_consumo.php';
    return !ia_apagada();
}
