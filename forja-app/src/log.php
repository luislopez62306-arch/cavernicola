<?php
declare(strict_types=1);
// Registro de errores y eventos de seguridad en var/log (fuera del alcance web). Nunca guarda correos, IP ni contraseñas en claro.

function var_dir(string $sub): string {
    $base = (string)cfg('var_dir', __DIR__ . '/../var');
    if (!is_dir($base)) { @mkdir($base, 0700, true); @file_put_contents($base . '/.htaccess', "Require all denied\n"); }
    $d = $base . '/' . $sub;
    if (!is_dir($d)) @mkdir($d, 0700, true);
    return $d;
}

/** Seudónimo estable para correlacionar sin guardar el dato. */
function anon(string $s): string { return substr(hash_hmac('sha256', strtolower($s), (string)cfg('db_pass', '') . '|' . (string)cfg('db_dsn', '')), 0, 12); }

function log_evento(string $evento, array $ctx = []): void {
    $linea = json_encode(['t' => date('c'), 'e' => $evento] + $ctx, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    $linea = preg_replace('/[^\s"\'@]+@[^\s"\'@]+\.[a-z]{2,}/i', '[correo]', (string)$linea);
    $dir = var_dir('log');
    if (@file_put_contents($dir . '/app-' . date('Y-m') . '.log', $linea . "\n", FILE_APPEND | LOCK_EX) === false) error_log('RIR ' . $linea);
    if (random_int(1, 200) === 1) foreach (glob($dir . '/*.log') ?: [] as $f) if (filemtime($f) < time() - 90 * 86400) @unlink($f);
}

function instalar_manejador_errores(): void {
    ini_set('display_errors', '0');
    ini_set('log_errors', '1');
    ini_set('error_log', var_dir('log') . '/php-' . date('Y-m') . '.log');
    // Errores fatales (memoria, tiempo, sintaxis) no pasan por el manejador de excepciones
    register_shutdown_function(function (): void {
        $f = error_get_last();
        if ($f && in_array($f['type'], [E_ERROR, E_PARSE, E_COMPILE_ERROR], true) && function_exists('alerta'))
            alerta('error_fatal', 'Error fatal en ' . basename($f['file']) . ':' . $f['line'], basename($f['file']) . ':' . $f['line']);
    });
    set_exception_handler(function (Throwable $e): void {
        $en = basename($e->getFile()) . ':' . $e->getLine();
        log_evento('error', ['tipo' => get_class($e), 'msg' => mb_substr($e->getMessage(), 0, 300), 'en' => $en]);
        // La alerta no lleva el mensaje: podría contener datos de una persona
        if (function_exists('alerta')) alerta('error_no_controlado', get_class($e) . ' en ' . $en . '. Detalle en var/log.', $en);
        if (PHP_SAPI === 'cli') { fwrite(STDERR, "Error interno. Revisa var/log.\n"); exit(1); }
        $caida = $e instanceof BaseCaida;
        if (!headers_sent()) { http_response_code($caida ? 503 : 500); if ($caida) header('Retry-After: 60'); }
        $ruta = (string)($_SERVER['SCRIPT_NAME'] ?? '');
        if (str_contains($ruta, '/api/')) { if (!headers_sent()) header('Content-Type: application/json'); echo $caida ? '{"error":"El servicio no está disponible ahora mismo. Lo que anotes queda en este dispositivo y se enviará después."}' : '{"error":"Error interno. Inténtalo de nuevo."}'; }
        else echo '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Error</title><p>' . ($caida ? 'El servicio no está disponible ahora mismo. Tus datos no se han borrado. Vuelve a intentarlo en unos minutos.' : 'Algo falló de nuestro lado. Inténtalo de nuevo en un momento.') . '</p></html>';
        exit;
    });
}
