<?php
declare(strict_types=1);
// Contexto del coach. Lo arma el servidor con lo que hay en la base; del navegador solo se acepta lo que
// se puede comprobar (rutina en pantalla e informe del motor, contrato window.forjaInforme() versión 1).

function coach_catalogo(): array {
    static $c = null;
    if ($c === null) { $c = []; foreach (json_decode((string)file_get_contents(__DIR__ . '/../data/ejercicios.json'), true) as $e) $c[$e['id']] = $e; }
    return $c;
}
/** Texto corto escrito por una persona: sin saltos, sin marcas que cierren bloques y con tope. */
function coach_corto($t, int $largo = 80): string {
    return mb_substr(trim((string)preg_replace('/\s+/u', ' ', str_replace(['<', '>'], ['‹', '›'], is_scalar($t) ? (string)$t : ''))), 0, $largo);
}
function coach_nombre(string $id, $propio): string { return coach_catalogo()[$id]['nombre'] ?? (coach_corto($propio) ?: 'Ejercicio propio'); }

/** La rutina que ve la persona, limitada a la forma esperada. */
function coach_rutina($in): array {
    $out = ['semana' => min(12, max(1, (int)($in['semana'] ?? 1))), 'dias' => []];
    $tramo = fn($v) => is_scalar($v) && preg_match('/^[0-9 –\-+x\/.s]{1,14}$/u', (string)$v) ? (string)$v : '';
    foreach (array_slice(array_filter((array)($in['dias'] ?? []), 'is_array'), 0, 7) as $d) {
        $dia = ['d' => min(9, max(1, (int)($d['d'] ?? 0))), 'nombre' => coach_corto($d['nombre'] ?? '', 60), 'ej' => []];
        foreach (array_slice(array_filter((array)($d['ej'] ?? []), 'is_array'), 0, 14) as $x) {
            $id = (string)(is_scalar($x['id'] ?? null) ? $x['id'] : '');
            $i = $x['i'] ?? null;
            if (!preg_match('/^[a-z0-9-]{2,32}$/', $id) || !is_int($i) || $i < 0 || $i > 30) continue;
            $dia['ej'][] = ['i' => $i, 'id' => $id, 'nombre' => coach_nombre($id, $x['nombre'] ?? ''), 'series' => min(10, max(1, (int)($x['series'] ?? 1))),
                'reps' => $tramo($x['reps'] ?? ''), 'rir' => $tramo($x['rir'] ?? ''), 'alt' => coach_corto($x['alt'] ?? '—') ?: '—', 'cambiado' => !empty($x['cambiado'])];
        }
        $out['dias'][] = $dia;
    }
    return $out;
}

/** Sesiones guardadas en la cuenta (las últimas 600), agrupadas por ejercicio y ordenadas por fecha. */
function coach_sesiones(int $uid): array {
    $s = db()->prepare('SELECT datos FROM entrenos WHERE usuario_id = ? ORDER BY actualizado DESC, clave DESC LIMIT 600'); $s->execute([$uid]);
    $por = [];
    foreach ($s->fetchAll(PDO::FETCH_COLUMN) as $j) {
        $e = json_decode((string)$j, true);
        if (is_array($e) && !empty($e['ej']) && !empty($e['s']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($e['f'] ?? ''))) $por[$e['ej']][] = $e;
    }
    foreach ($por as &$v) usort($v, fn($a, $b) => strcmp($a['f'], $b['f']) ?: (($a['d'] ?? 0) <=> ($b['d'] ?? 0)));
    return $por;
}

/** Cifras de la semana: se cuentan aquí, del registro; la IA solo las comenta. */
function coach_semana(array $sesiones): array {
    $desde = date('Y-m-d', strtotime('-6 days')); $antes = date('Y-m-d', strtotime('-13 days'));
    $sem = ['sesiones' => [], 'series' => 0, 'ejercicios' => []]; $ant = ['sesiones' => [], 'series' => 0]; $musculos = []; $marcas = [];
    foreach ($sesiones as $id => $lista) {
        $previo = 0.0; $ahora = 0.0;
        foreach ($lista as $e) {
            $max = max(array_map(fn($x) => (float)($x[0] ?? 0), $e['s']));
            if ($e['f'] < $desde) $previo = max($previo, $max); else $ahora = max($ahora, $max);
            if ($e['f'] >= $desde) {
                $sem['sesiones'][$e['f'] . '|' . ($e['d'] ?? 0)] = 1; $sem['series'] += count($e['s']); $sem['ejercicios'][$id] = 1;
                $m = coach_catalogo()[$id]['musculo'] ?? coach_corto($e['m'] ?? '', 40) ?: 'Otro';
                $musculos[$m] = ($musculos[$m] ?? 0) + count($e['s']);
            } elseif ($e['f'] >= $antes) { $ant['sesiones'][$e['f'] . '|' . ($e['d'] ?? 0)] = 1; $ant['series'] += count($e['s']); }
        }
        // En los asistidos el número es la ayuda: más no es mejor
        if ((coach_catalogo()[$id]['carga'] ?? 'externa') === 'externa' && $previo > 0 && $ahora > $previo)
            $marcas[] = ['ejercicio' => coach_nombre($id, end($lista)['n'] ?? ''), 'kg' => $ahora, 'antes' => $previo];
    }
    arsort($musculos);
    return ['semana' => ['sesiones' => count($sem['sesiones']), 'series' => $sem['series'], 'ejercicios' => count($sem['ejercicios'])],
        'anterior' => ['sesiones' => count($ant['sesiones']), 'series' => $ant['series']], 'musculos' => $musculos ?: new stdClass(), 'marcas' => array_slice($marcas, 0, 5)];
}

function coach_semana_permitida(array $c, callable $limpio): array {
    foreach ($c['marcas'] as &$m) $m['ejercicio'] = $limpio($m['ejercicio'], 'Ejercicio propio');
    unset($m);
    $mus = [];
    foreach ((array)$c['musculos'] as $k => $n) { $k = $limpio((string)$k, 'Otro'); $mus[$k] = ($mus[$k] ?? 0) + $n; }
    $c['musculos'] = $mus ?: new stdClass();
    return $c;
}

/** Del informe del motor solo entra lo que cuadra con el registro: estado y 1RM estimado dentro de lo posible, y constancia en números. */
function coach_informe($in, array $sesiones): array {
    $out = ['ejercicios' => []];
    if (!is_array($in) || ($in['version'] ?? null) !== 1) return $out;
    foreach (array_slice((array)($in['ejercicios'] ?? []), 0, 200) as $x) {
        $id = is_array($x) && is_string($x['id'] ?? null) ? $x['id'] : '';
        if (!isset($sesiones[$id])) continue;
        $max = 0.0; foreach ($sesiones[$id] as $e) foreach ($e['s'] as $s) $max = max($max, (float)($s[0] ?? 0));
        $f = ['id' => $id];
        if (in_array($x['estado'] ?? null, ['progresa', 'estancado', 'sin_datos'], true)) $f['estado'] = $x['estado'];
        $rm = $x['mejor_1rm_estimado'] ?? null;
        if ((is_int($rm) || is_float($rm)) && $rm >= $max * 0.99 && $rm <= $max * 1.51) $f['e1rm_estimado'] = round((float)$rm, 1);
        $out['ejercicios'][] = $f;
    }
    $a = $in['adherencia'] ?? null;
    if (is_array($a)) foreach (['racha' => 520, 'porcentaje' => 100, 'dias' => 7] as $k => $tope)
        if (is_int($a[$k] ?? null) && $a[$k] >= 0 && $a[$k] <= $tope) $out['adherencia'][$k] = $a[$k];
    return $out;
}

/**
 * Cambios que propone el motor de la app (window.forjaCambios). La app corre en el navegador: solo entra lo que cuadra con el
 * registro del servidor (ejercicio de la rutina, con sesiones suficientes) y el texto se escribe aquí.
 */
function coach_cambios($in, array $rutina, array $sesiones): array {
    $out = []; $txt = ['menos' => 'quitar una serie', 'mas' => 'añadir una serie', 'reps' => 'cambiar el rango de repeticiones', 'cambio' => 'cambiarlo por otro con la misma función'];
    foreach (array_slice((array)$in, 0, 5) as $c) {
        if (!is_array($c) || !is_string($c['tipo'] ?? null) || !isset($txt[$c['tipo']]) || count($out) >= 2) continue;
        foreach ($rutina['dias'] as $d) if ($d['d'] === ($c['dia'] ?? null)) foreach ($d['ej'] as $e)
            if ($e['i'] === ($c['indice'] ?? null) && count($sesiones[$e['id']] ?? []) >= 4) $out[] = ['dia' => $d['d'], 'indice' => $e['i'], 'ejercicio' => $e['nombre'], 'cambio' => $txt[$c['tipo']], 'motivo' => 'estancado: ' . count($sesiones[$e['id']]) . ' sesiones registradas'];
    }
    return $out;
}

/** Ajustes del entrenador y molestias marcadas (estas últimas solo con su autorización). */
function coach_ajustes(int $uid): array {
    $s = db()->prepare('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0'); $s->execute([$uid]);
    $over = json_decode((string)$s->fetchColumn(), true)['over'] ?? [];
    $m = $over['motor'] ?? [];
    $molestias = [];
    if (consentimiento_recup($uid)) foreach ((array)$over as $k => $v) if (str_starts_with((string)$k, 'dolor|') && $v) $molestias[] = substr((string)$k, 6);
    return ['nivel' => in_array($m['nivel'] ?? '', ['principiante', 'intermedio', 'avanzado'], true) ? $m['nivel'] : null,
        'dias' => isset($m['dias']) ? min(7, max(1, (int)$m['dias'])) : null, 'molestias' => $molestias];
}

/** Todo lo que puede ver la IA sobre esta persona. Sin nombre, correo ni medidas corporales. */
function coach_contexto(int $uid, array $rutina, $informe, array $perfil, array $memoria, array $sesiones): array {
    $a = coach_ajustes($uid); $salud = consentimiento_salud($uid); $recup = consentimiento_recup($uid);
    uasort($sesiones, fn($x, $y) => strcmp(end($y)['f'], end($x)['f']));
    // Los nombres los escribe la persona (o vienen de una rutina adoptada): sin autorización no viaja lo que hable de salud
    $limpio = fn(string $t, string $vacio) => coach_permitido($t, $salud, $recup) ? $t : $vacio;
    foreach ($rutina['dias'] as &$d) {
        $d['nombre'] = $limpio($d['nombre'], '');
        foreach ($d['ej'] as &$e) { $e['nombre'] = $limpio($e['nombre'], 'Ejercicio propio'); $e['alt'] = $limpio($e['alt'], '—'); }
        unset($e);
    }
    unset($d);
    $hist = [];
    foreach (array_slice($sesiones, 0, 20, true) as $id => $lista)
        $hist[] = ['id' => $id, 'nombre' => $limpio(coach_nombre($id, end($lista)['n'] ?? ''), 'Ejercicio propio'), 'veces' => count($lista),
            'sesiones' => array_map(fn($e) => ['fecha' => $e['f'], 'series' => array_slice($e['s'], 0, 10)] + ($recup && !empty($e['c']) ? ['cansado' => true] : []), array_slice($lista, -4))];
    $ctx = ['hoy' => date('Y-m-d'), 'perfil' => $perfil, 'nivel' => $a['nivel'], 'dias_por_semana' => $a['dias'],
        'memoria' => array_values(array_filter(array_column($memoria, 'texto'), fn($t) => coach_permitido($t, $salud, $recup))),
        'cifras' => coach_semana_permitida(coach_semana($sesiones), $limpio), 'historial' => $hist, 'informe_del_motor' => coach_informe($informe, $sesiones), 'rutina' => $rutina];
    if ($a['molestias']) $ctx['ejercicios_con_molestia_marcada'] = array_map(fn($id) => coach_nombre($id, ''), $a['molestias']);
    return $ctx;
}
