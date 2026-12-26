<?php
declare(strict_types=1);
// Carpetas privadas (copias, claves y fotografías): siempre fuera de lo que publica el servidor web.

/** Carpeta junto a public_html (nunca dentro). */
function copia_fuera_de_la_web(string $nombre): string {
    $app = str_replace('\\', '/', (string)realpath(__DIR__ . '/..'));
    foreach (['/public_html', '/htdocs'] as $web) {
        $i = strpos($app . '/', $web . '/');
        if ($i !== false) return substr($app, 0, $i) . '/' . $nombre;
    }
    return dirname($app) . '/' . $nombre;
}
/** ¿La carpeta queda dentro de una zona que el servidor web publica? */
function copia_es_publica(string $dir): bool {
    $real = str_replace('\\', '/', realpath($dir) ?: $dir) . '/';
    $public = realpath(__DIR__ . '/../public');   // no existe si el contenido de public/ se subió directamente a public_html
    return str_contains($real, '/public_html/') || str_contains($real, '/htdocs/')
        || ($public !== false && str_starts_with($real, str_replace('\\', '/', $public) . '/'));
}
