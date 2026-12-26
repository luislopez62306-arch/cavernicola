<?php
declare(strict_types=1);
// Resúmenes de alimentación, descanso y rendimiento para el coach. Son cuentas, no interpretaciones: las mismas que hace la app
// (NUT.resumen, MOTOR.mediaDescanso y MOTOR.tendenciasDescanso; la paridad se prueba en tests/fase7/servidor-7e.js).
//   · La persona ve su resumen con la autorización del módulo.
//   · A la IA solo le llegan promedios, y solo con la autorización específica (coach_nutri, coach_descanso). Nunca la lista de alimentos ni las fotos.
require_once __DIR__ . '/registros.php';

const NUTRI_CAMPOS = ['kcal', 'proteina_g', 'carbohidratos_g', 'grasa_g', 'fibra_g'];
const DESCANSO_CAMPOS = ['h', 'cal', 'fat', 'est', 'mus'];

/** Redondeo como Math.round de JavaScript, para que las cifras coincidan con las de la pantalla. */
function js_round(float $n, int $dec = 0): float { $f = 10 ** $dec; return floor($n * $f + 0.5) / $f; }
function es_num(float $n): string { return str_replace('.', ',', (string)round($n, 1)); }
function dia_mas(string $f, int $n): string { return gmdate('Y-m-d', strtotime($f . ' 00:00:00 UTC') + $n * 86400); }

/** Registros de un módulo cuya clave empieza por $pre y cuya fecha cae entre dos días. */
function registros_entre(int $uid, string $m, string $pre, string $desde, string $hasta): array {
    $s = db()->prepare('SELECT clave, datos FROM registros WHERE usuario_id = ? AND modulo = ? AND clave >= ? AND clave < ? ORDER BY clave');
    $s->execute([$uid, $m, $pre . $desde, $pre . dia_mas($hasta, 1)]);
    $o = []; foreach ($s->fetchAll() as $f) $o[$f['clave']] = json_decode($f['datos'], true) ?: [];
    return $o;
}

/** Media de los días CON registro. $regs: claves d|fecha|id y h|fecha. */
function nutri_resumen(array $regs, string $hoy, int $n): array {
    $desde = dia_mas($hoy, 1 - $n); $dias = []; $agua = [];
    foreach ($regs as $k => $x) {
        $p = explode('|', (string)$k); if (($p[1] ?? '') < $desde || $p[1] > $hoy) continue;
        if ($p[0] === 'd') $dias[$p[1]][] = $x; elseif ($p[0] === 'h' && ($x['ml'] ?? 0) > 0) $agua[] = $x['ml'];
    }
    $suma = [0.0, 0.0, 0.0, 0.0, 0.0]; $falta = [0, 0, 0, 0, 0];
    foreach ($dias as $items) {
        $t = [0.0, 0.0, 0.0, 0.0, 0.0];
        foreach ($items as $x) foreach ($x['v'] as $i => $v) if ($v === null) $falta[$i]++; else $t[$i] += $v * $x['g'] / 100;
        foreach ($t as $i => $v) $suma[$i] += js_round($v, $i ? 1 : 0);
    }
    $c = count($dias);
    return ['dias' => $c, 'media' => array_map(fn($i) => $c ? js_round($suma[$i] / $c, $i ? 1 : 0) : null, range(0, 4)), 'falta' => $falta, 'agua' => $agua ? js_round(array_sum($agua) / count($agua)) : null, 'dias_agua' => count($agua)];
}

/** Media de cada campo en los $n días que acaban en $hasta, contando solo los días en que se anotó. */
function descanso_media(array $diario, string $hasta, int $n): array {
    $desde = dia_mas($hasta, 1 - $n); $v = array_filter($diario, fn($f) => $f >= $desde && $f <= $hasta, ARRAY_FILTER_USE_KEY); $o = ['dias' => count($v)];
    foreach (DESCANSO_CAMPOS as $c) {
        $l = array_values(array_filter(array_map(fn($x) => $x[$c] ?? null, $v), fn($x) => $x !== null));
        $o[$c] = $l ? js_round(array_sum($l) / count($l), 1) : null; $o['n_' . $c] = count($l);
    }
    return $o;
}
/** Frases de cambio entre las dos últimas semanas; hacen falta 3 días anotados en cada una. */
function descanso_cambios(array $diario, string $hoy): array {
    $a = descanso_media($diario, dia_mas($hoy, -7), 7); $b = descanso_media($diario, $hoy, 7); $o = [];
    $par = fn(string $c) => $a['n_' . $c] >= 3 && $b['n_' . $c] >= 3 ? $b[$c] - $a[$c] : null; $n1 = fn(float $x) => es_num(js_round(abs($x), 1));
    if (($h = $par('h')) !== null && abs($h) >= 0.5) $o[] = 'Dormiste ' . $n1($h) . ' h ' . ($h < 0 ? 'menos' : 'más') . ' por noche que la semana anterior.';
    foreach (['cal' => 'La calidad del descanso', 'fat' => 'La fatiga', 'est' => 'El estrés', 'mus' => 'La carga muscular'] as $c => $t)
        if (($x = $par($c)) !== null && abs($x) >= 0.7) $o[] = $t . ' que anotas ' . ($x > 0 ? 'subió' : 'bajó') . ' de ' . $n1($a[$c]) . ' a ' . $n1($b[$c]) . ' sobre 5.';
    return $o;
}

/** Cuatro semanas de constancia y el mejor peso por ejercicio en los últimos 28 días frente a los 28 anteriores. */
function coach_mes(array $sesiones, ?int $porSemana): array {
    $hoy = date('Y-m-d'); $sem = array_fill(0, 4, ['sesiones' => [], 'series' => 0]); $rend = [];
    foreach ($sesiones as $id => $lista) {
        $a = [0.0, 0, 0.0, 0];   // ahora: kg, reps; antes: kg, reps
        foreach ($lista as $e) {
            $d = (int)round((strtotime($hoy . ' UTC') - strtotime($e['f'] . ' UTC')) / 86400); if ($d < 0) continue;
            if ($d < 28) { $i = intdiv($d, 7); $sem[$i]['sesiones'][$e['f'] . '|' . ($e['d'] ?? 0)] = 1; $sem[$i]['series'] += count($e['s']); }
            if ($d < 56) foreach ($e['s'] as $s) { $k = $d < 28 ? 0 : 2; $kg = (float)($s[0] ?? 0); $r = (int)($s[1] ?? 0); if ($kg > $a[$k] || ($kg === $a[$k] && $r > $a[$k + 1])) { $a[$k] = $kg; $a[$k + 1] = $r; } }
        }
        if ($a[0] > 0 && $a[2] > 0 && (coach_catalogo()[$id]['carga'] ?? 'externa') === 'externa')
            $rend[] = ['ejercicio' => coach_nombre($id, end($lista)['n'] ?? ''), 'mejor_28_dias' => ['kg' => $a[0], 'reps' => $a[1]], 'mejor_28_anteriores' => ['kg' => $a[2], 'reps' => $a[3]]];
    }
    usort($rend, fn($x, $y) => abs($y['mejor_28_dias']['kg'] - $y['mejor_28_anteriores']['kg']) <=> abs($x['mejor_28_dias']['kg'] - $x['mejor_28_anteriores']['kg']) ?: strcmp($x['ejercicio'], $y['ejercicio']));
    return ['semanas' => array_map(fn($s) => ['sesiones' => count($s['sesiones']), 'series' => $s['series']], $sem), 'previstas_por_semana' => $porSemana, 'rendimiento' => array_slice($rend, 0, 8)];
}

/** Autorizaciones que cuentan para el coach: 'ver' = calcularlo para la persona; 'ia' = mandarlo al proveedor. */
function coach_permisos(int $uid): array {
    $o = [];
    foreach (['nutri' => 'coach_nutri', 'desc' => 'coach_descanso'] as $m => $t) { $ver = modulo_permitido($uid, $m); $o[$m] = ['ver' => $ver, 'ia' => $ver && consentimiento($uid, $t, CONSENTIMIENTOS[$t][0])]; }
    return $o;
}
/** Promedios de 7 y 28 días y objetivos. Si la persona ocultó las calorías, no aparecen en ningún sitio. */
function coach_nutri(int $uid): array {
    $hoy = date('Y-m-d'); $desde = dia_mas($hoy, -27); $s = db()->prepare("SELECT datos FROM registros WHERE usuario_id = ? AND modulo = 'nutri' AND clave = 'o'"); $s->execute([$uid]); $obj = json_decode((string)$s->fetchColumn(), true) ?: [];
    $regs = registros_entre($uid, 'nutri', 'd|', $desde, $hoy) + registros_entre($uid, 'nutri', 'h|', $desde, $hoy); $cal = !empty($obj['cal']);
    $una = function (int $n) use ($regs, $hoy, $cal): array {
        $r = nutri_resumen($regs, $hoy, $n); $o = ['dias_anotados' => $r['dias'], 'de' => $n];
        if ($r['dias']) foreach (NUTRI_CAMPOS as $i => $c) if (($i || $cal) && !($i === 4 && $r['falta'][4])) $o[$c] = $r['media'][$i];
        if ($r['agua'] !== null) $o['agua_ml'] = $r['agua'];
        if (array_sum($r['falta'])) $o['nota'] = 'Hay alimentos sin algún dato: las medias pueden quedarse cortas.';
        return $o;
    };
    $ob = []; foreach (['k' => 'kcal', 'p' => 'proteina_g', 'h' => 'carbohidratos_g', 'g' => 'grasa_g', 'a' => 'agua_ml'] as $k => $t) if (isset($obj[$k]) && ($k !== 'k' || $cal)) $ob[$t] = $obj[$k];
    return ['media_7_dias' => $una(7), 'media_28_dias' => $una(28), 'objetivos_que_puso_la_persona' => $ob ?: new stdClass(), 'calorias_visibles' => $cal];
}
function coach_descanso(int $uid): array {
    $hoy = date('Y-m-d'); $d = registros_entre($uid, 'desc', '', dia_mas($hoy, -27), $hoy); $n = ['h' => 'horas_de_sueno', 'cal' => 'calidad_1_a_5', 'fat' => 'fatiga_1_a_5', 'est' => 'estres_1_a_5', 'mus' => 'carga_muscular_1_a_5'];
    $una = function (string $hasta, int $dias) use ($d, $n): array { $m = descanso_media($d, $hasta, $dias); $o = ['dias_anotados' => $m['dias'], 'de' => $dias]; foreach ($n as $c => $t) if ($m[$c] !== null) $o[$t] = $m[$c]; return $o; };
    return ['ultimos_7_dias' => $una($hoy, 7), 'los_7_anteriores' => $una(dia_mas($hoy, -7), 7), 'media_28_dias' => $una($hoy, 28), 'cambios' => descanso_cambios($d, $hoy), 'aviso' => 'Son valoraciones de la persona, no mediciones.'];
}

// ---------- respuestas sin IA ----------
function coach_texto_nutri(array $n): string {
    $d = $n['media_7_dias']; $per = '7 días'; if (!$d['dias_anotados']) { $d = $n['media_28_dias']; $per = '28 días'; }
    if (!$d['dias_anotados']) return 'No hay comidas anotadas en los últimos 28 días, así que no puedo resumir tu alimentación.';
    $p = []; $ob = (array)$n['objetivos_que_puso_la_persona']; $u = ['kcal' => 'kcal', 'proteina_g' => 'g de proteína', 'carbohidratos_g' => 'g de carbohidratos', 'grasa_g' => 'g de grasa', 'fibra_g' => 'g de fibra'];
    foreach ($u as $c => $t) if (isset($d[$c])) $p[] = es_num((float)$d[$c]) . " $t" . (isset($ob[$c]) ? ' (tu objetivo: ' . es_num((float)$ob[$c]) . ')' : '');
    return "Media de los días que anotaste en los últimos $per ({$d['dias_anotados']}): " . implode(', ', $p) . '.' . (isset($d['nota']) ? ' ' . $d['nota'] : '') . ' Los días sin anotar no cuentan.';
}
function coach_texto_descanso(array $r): string {
    $d = $r['ultimos_7_dias']; if (!$d['dias_anotados']) return 'No hay descanso anotado en los últimos 7 días, así que no puedo decirte cómo va.';
    $p = []; foreach (['horas_de_sueno' => 'h de sueño', 'calidad_1_a_5' => 'calidad', 'fatiga_1_a_5' => 'fatiga', 'estres_1_a_5' => 'estrés', 'carga_muscular_1_a_5' => 'carga muscular'] as $c => $t) if (isset($d[$c])) $p[] = $c === 'horas_de_sueno' ? es_num((float)$d[$c]) . " $t" : "$t " . es_num((float)$d[$c]) . ' de 5';
    return "Últimos 7 días ({$d['dias_anotados']} anotados): " . implode(', ', $p) . '. ' . ($r['cambios'] ? implode(' ', $r['cambios']) : 'No hay un cambio claro respecto a la semana anterior.') . ' Son tus propias valoraciones, no mediciones.';
}
function coach_texto_mes(array $m, string $que): string {
    if ($que === 'cumplimiento') {
        $s = array_reverse(array_column($m['semanas'], 'sesiones')); if (!array_sum($s)) return 'No hay sesiones registradas en las últimas 4 semanas.';
        return 'Sesiones en las últimas 4 semanas, de la más antigua a la actual: ' . implode(', ', $s) . '.' . ($m['previstas_por_semana'] ? " Tu plan prevé {$m['previstas_por_semana']} por semana." : '') . ' Un descanso cuando hace falta no es un fallo.';
    }
    $l = []; foreach ($m['rendimiento'] as $r) { $a = $r['mejor_28_anteriores']; $b = $r['mejor_28_dias']; if ($a !== $b && count($l) < 4) $l[] = $r['ejercicio'] . ' (' . es_num($a['kg']) . ' kg × ' . $a['reps'] . ' → ' . es_num($b['kg']) . ' kg × ' . $b['reps'] . ')'; }
    if (!$m['rendimiento']) return 'Aún no puedo comparar: hacen falta sesiones del mismo ejercicio en los últimos 28 días y en los 28 anteriores.';
    return $l ? 'Tu mejor serie de los últimos 28 días frente a los 28 anteriores: ' . implode('; ', $l) . '.' : 'Tus mejores series de los últimos 28 días son iguales a las de los 28 anteriores.';
}
/** Tema de una pregunta: decide qué cuenta se enseña cuando no hay IA. */
function coach_tema(string $t): string {
    if (preg_match('/aliment|nutrici|dieta|prote[ií]na|calor[ií]a|kcal|carbohidrato|fibra|\bcom(o|iendo|idas?)\b.*(bien|mal|va|voy)/iu', $t) && !preg_match('/c[oó]mo (subo|hago|puedo)/iu', $t)) return 'nutri';
    if (preg_match('/descans(o|ando)\b|sue[ñn]o|dorm|fatiga|estr[eé]s|recuper/iu', $t) && !preg_match('/entre series/iu', $t)) return 'descanso';
    if (preg_match('/cumpl|constan|adheren|faltad|asisten/iu', $t)) return 'cumplimiento';
    if (preg_match('/rendimiento|m[aá]s fuerte|fuerza|evoluci/iu', $t)) return 'rendimiento';
    if (preg_match('/propon|qu[eé] (cambi|ajust)|adapta|estanca/iu', $t)) return 'propuestas';
    return '';
}

/** Cantidades de energía, nutrientes o sueño que la IA dice y que no están en los datos ni en la pregunta. */
function coach_cifras_ajenas(string $respuesta, string $datos): array {
    $norm = fn(string $t) => (string)preg_replace(['/(?<=\d)[.,\x{202F}\x{00A0} ](?=\d{3}(?!\d))/u', '/(?<=\d),(?=\d)/'], ['', '.'], $t); $r = $norm($respuesta); $hay = [];
    preg_match_all('/\d+(?:\.\d+)?/', $norm($datos), $m); foreach ($m[0] as $n) { $hay[(string)(float)$n] = 1; $hay[(string)round((float)$n)] = 1; }
    preg_match_all('/(\d+(?:\.\d+)?)\s*(?:kcal|calor[ií]as|(?:g|gramos)\b(?=\s*(?:\/|por|al|de (?:prote|carbo|gras|fibr)))|ml\b|(?:h|horas)\b(?=[^.]{0,20}(?:sue|dorm|noche)))/iu', $r, $x);
    return array_values(array_filter($x[1], fn($n) => !isset($hay[(string)(float)$n])));
}
