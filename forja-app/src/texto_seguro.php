<?php
declare(strict_types=1);

// Regla única sobre dolor: ningún texto puede invitar a entrenar tolerándolo.
// La fuente es tools/seguridad.json; tools/build.py la copia a data/seguridad.json.
// La misma lógica existe en tools/seguridad.js y las pruebas comparan ambas.

function seguridad(): array {
    static $s = null;
    return $s ??= json_decode((string)file_get_contents(__DIR__ . '/../data/seguridad.json'), true, 16, JSON_THROW_ON_ERROR);
}
if (!defined('REGLA_DOLOR')) define('REGLA_DOLOR', seguridad()['regla_dolor']);

function texto_inseguro(string $t): bool {
    foreach (seguridad()['patrones_tolerancia'] as $p) if (preg_match('~' . $p . '~iu', $t) === 1) return true;
    return false;
}

/** Cambia cada frase que tolera dolor por la regla (una sola vez). El resto no se toca. */
function texto_seguro(string $t): string {
    if (!texto_inseguro($t)) return $t;
    $puesta = false; $out = [];
    foreach (preg_split('/(?<=[.!?])\s+/u', $t) ?: [$t] as $frase) {
        if (!texto_inseguro($frase)) $out[] = $frase;
        elseif (!$puesta) { $out[] = REGLA_DOLOR; $puesta = true; }
    }
    return implode(' ', $out);
}

/** Una rutina (generada ahora o guardada hace tiempo) lista para mostrar. No modifica lo almacenado. */
function rutina_segura(array $r): array {
    array_walk_recursive($r, function (&$v) { if (is_string($v)) $v = texto_seguro($v); });
    return $r;
}
