<?php
declare(strict_types=1);
// Formato de las copias de seguridad, compartido por bin/backup.php y bin/restore.php.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

// Orden de restauración: primero usuarios (las demás dependen). No se copian enlaces de recuperación ni contadores.
const COPIA_TABLAS = ['usuarios', 'progreso', 'progreso_historial', 'rutinas', 'stripe_eventos'];

function copia_conexion(): PDO {
    $c = require __DIR__ . '/../config.php';
    return new PDO($c['db_dsn'], $c['db_user'] ?? null, $c['db_pass'] ?? null,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
}

function copia_huella(array $tablas): string { return hash('sha256', (string)json_encode($tablas, JSON_UNESCAPED_UNICODE)); }

/** Lee y comprueba una copia. Devuelve las tablas o lanza una excepción. */
function copia_leer(string $file): array {
    $bruto = is_file($file) ? file_get_contents($file) : false;
    $json = $bruto !== false ? @gzdecode($bruto) : false;
    $d = $json !== false ? json_decode($json, true) : null;
    if (!is_array($d) || !isset($d['usuarios']) || !is_array($d['usuarios'])) throw new RuntimeException('Copia no válida: no es un archivo de copia de RIR o está corrupto.');
    $tablas = array_intersect_key($d, array_flip(array_merge(COPIA_TABLAS, ['reset_tokens'])));
    if (isset($d['huella'])) {   // las copias anteriores a la fase 1 no traen huella
        if (!hash_equals((string)$d['huella'], copia_huella($tablas))) throw new RuntimeException('Copia no válida: el contenido no coincide con su huella (corrupta o modificada).');
    }
    unset($tablas['reset_tokens']);
    return $tablas;
}

/** ¿La carpeta queda dentro de una zona que el servidor web publica? */
function copia_es_publica(string $dir): bool {
    $real = str_replace('\\', '/', realpath($dir) ?: $dir) . '/';
    $public = realpath(__DIR__ . '/../public');   // no existe si el contenido de public/ se subió directamente a public_html
    return str_contains($real, '/public_html/') || str_contains($real, '/htdocs/')
        || ($public !== false && str_starts_with($real, str_replace('\\', '/', $public) . '/'));
}

/** Carpeta por defecto: junto a public_html (nunca dentro). */
function copia_carpeta_defecto(): string {
    $app = str_replace('\\', '/', (string)realpath(__DIR__ . '/..'));
    foreach (['/public_html', '/htdocs'] as $web) {
        $i = strpos($app . '/', $web . '/');
        if ($i !== false) return substr($app, 0, $i) . '/backups-rir';
    }
    return dirname($app) . '/backups-rir';
}
