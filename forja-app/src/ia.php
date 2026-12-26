<?php
declare(strict_types=1);

// Coach IA: pide a Claude una rutina en JSON validado por esquema (structured outputs).
// Requiere `composer install` y anthropic_api_key en config.php. Los límites y el registro están en ia_consumo.php.

require_once __DIR__ . '/generador.php';
require_once __DIR__ . '/ia_consumo.php';

/** La IA elige ejercicios, series y rangos; músculo, técnica y alternativa salen del catálogo. */
function rutina_schema(): array {
    $str = ['type' => 'string'];
    $obj = fn(array $p) => ['type' => 'object', 'properties' => $p, 'required' => array_keys($p), 'additionalProperties' => false];
    $ej = $obj(['nombre' => $str, 'series' => ['type' => 'integer'], 'reps' => $str, 'rir' => $str, 'descanso' => $str]);
    $dia = $obj(['nombre' => $str, 'ejercicios' => ['type' => 'array', 'items' => $ej]]);
    return $obj(['nombre' => $str, 'resumen' => $str, 'dias' => ['type' => 'array', 'items' => $dia], 'notas' => ['type' => 'array', 'items' => $str]]);
}

const IA_SYSTEM = <<<TXT
Diseñas rutinas de entrenamiento de fuerza e hipertrofia en español. Cumple siempre las reglas y el catálogo que van con cada petición: después se comprueban y una rutina que no las cumpla se descarta.
- No cambies los números de las reglas ni inventes otros. No añadas series fuera de los máximos.
- No diagnostiques, no presentes la rutina como rehabilitación y no propongas umbrales de dolor ni seguir entrenando con molestia.
- No atribuyas la rutina a ningún entrenador ni cites estudios.
- Nunca recomiendes esteroides, SARMs, diuréticos ni fármacos.
- En "notas" explica en pocas frases por qué elegiste ese reparto.
TXT . "\n- Regla fija sobre dolor: " . REGLA_DOLOR;

/** La IA propone; aquí se completa con el catálogo y se comprueba con las mismas reglas que el generador. */
function rutina_valida($d, ?array $p = null): ?array {
    if (!is_array($d) || !is_array($d['dias'] ?? null) || !$d['dias'] || count($d['dias']) > 7) return null;
    $motor = MotorRutinas::deArchivos(); $p = gen_params($p ?? []); $txt = fn($v, int $n) => mb_substr(is_scalar($v) ? (string)$v : '', 0, $n);
    $dias = [];
    foreach (array_values($d['dias']) as $i => $dia) {
        if (!is_array($dia) || !is_array($dia['ejercicios'] ?? null) || !$dia['ejercicios'] || count($dia['ejercicios']) > 12) return null;
        $ids = []; $filas = [];
        foreach ($dia['ejercicios'] as $x) {
            $f = is_array($x) && is_string($x['nombre'] ?? null) ? $motor->porNombre($x['nombre']) : null;
            if (!$f) return null;   // fuera del catálogo
            $ids[] = $f['id']; $filas[] = [$x, $f];
        }
        $ej = [];
        foreach ($filas as [$x, $f]) {
            $alt = $motor->alternativas($f['id'], $p, $ids, 1)[0] ?? null;
            $ej[] = ['id' => $f['id'], 'nombre' => $f['nombre'], 'musculo' => $f['musculo'], 'tipo' => $f['tipo'], 'series' => (int)($x['series'] ?? 0), 'extra' => 0, 'reps' => $txt($x['reps'] ?? '', 20), 'rir' => $txt($x['rir'] ?? '', 10), 'tempo' => '3-1-1',
                'descanso' => $txt($x['descanso'] ?? '', 20), 'tecnica' => $f['instrucciones'], 'alternativa' => $alt ? $motor->ficha($alt)['nombre'] : '—', 'tech' => ''];
        }
        $dias[] = ['nombre' => $txt($dia['nombre'] ?? '', 80) ?: 'Día ' . ($i + 1), 'ejercicios' => $ej, 'finisher' => ''];
    }
    $r = ['v' => 2, 'origen' => 'ia', 'nombre' => $txt($d['nombre'] ?? '', 120) ?: 'Rutina del coach IA', 'nivel' => $p['nivel'], 'objetivo' => $p['objetivo'], 'resumen' => $txt($d['resumen'] ?? '', 600), 'dias' => $dias, 'semanas' => $p['semanas'],
        'notas' => array_map(fn($n) => $txt($n, 300), array_slice(array_values((array)($d['notas'] ?? [])), 0, 6))];
    if ($fallos = $motor->validar($r, $p)) { error_log('RIR IA: rutina descartada: ' . implode(',', array_unique(array_column($fallos, 'tipo')))); return null; }
    return rutina_segura($r);
}

/** Pide una rutina a la IA pasando por el control de consumo. Devuelve el resultado de ia_consultar(). */
function generar_rutina_ia(int $uid, array $p, string $clave): array {
    return ia_consultar($uid, 'rutina', $clave, $p, rutina_peticion($p), fn($d) => rutina_valida($d, $p));
}
function rutina_peticion(array $p): array {
    $m = MotorRutinas::deArchivos(); $p = gen_params($p); $R = $m->R;
    $prio = array_map(fn($k) => mb_strtolower($R['musculos'][$k]), $p['prioridades']);
    $pedido = sprintf('Diseña una rutina de %d días por semana. Nivel: %s. Objetivo: %s. Prioridades: %s. Reparto sugerido: %s. Lesión o molestia: %s.',
        $p['dias'], $p['nivel'], $R['objetivos'][$p['objetivo']]['l'], $prio ? implode(', ', $prio) : 'ninguna', $R['repartos'][$m->elegirReparto($p)['clave']]['l'], $p['les'] === 'ninguna' ? 'ninguna' : LES_LABEL[$p['les']])
        . "\nReglas:\n" . $m->reglasTexto($p) . "\nCatálogo (usa el nombre exacto): " . implode('; ', $m->nombresPara($p)) . '.';
    return ['system' => IA_SYSTEM, 'messages' => [['role' => 'user', 'content' => $pedido]], 'schema' => rutina_schema(), 'max_tokens' => 16000];
}
