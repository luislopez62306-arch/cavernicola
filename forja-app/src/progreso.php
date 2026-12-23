<?php
declare(strict_types=1);
// Reglas para guardar el progreso sin perderlo:
//  · un guardado normal SOLO añade o cambia; nunca borra lo que no viene en la petición
//  · reiniciar (otro bloque, otra rutina, importar) es explícito, guarda copia y sube la "generación"
//  · una escritura con generación antigua se rechaza, para que un dispositivo desfasado no resucite datos

require_once __DIR__ . '/historial.php';
require_once __DIR__ . '/mediciones.php';

/** Claves de «over» que se combinan campo a campo entre dispositivos: notas, ajustes de un ejercicio, perfil y decisiones. */
const SEMANAS_MAX = 12;   // los bloques duran 4, 6, 8 o 12 semanas
const OVER_FUSIONABLE = '/^(nota\|.*|\d{1,2}\|\d{1,2}|motor|meta|aviso|perfil|metodo|lugares|inicio|desc\|\d{1,2}|(ses|orden)\|[\d|]{1,5}|metaf\|[a-z0-9-]+|dec\|[a-z0-9-]+)$/';

const HISTORIAL_MAX = 15;

function limpiar_series($sets): array {
    $clean = [];
    foreach ((is_array($sets) ? $sets : []) as $k => $v) {
        if (!is_string($k) || !preg_match('/^\d{1,2}\|\d{1,2}\|\d{1,2}$/', $k) || !is_array($v)) continue;
        $txt = fn($x) => is_scalar($x) ? (string)$x : '';
        $num = fn($x) => str_starts_with(ltrim($txt($x)), '-') ? '' : $txt($x);   // quitar el signo convertiría -5 en 5
        $clean[$k] = [
            'kg' => mb_substr(preg_replace('/[^0-9.,]/', '', $num($v['kg'] ?? '')), 0, 7),
            'r' => mb_substr(preg_replace('/[^0-9]/', '', $num($v['r'] ?? '')), 0, 3),
            'ok' => !empty($v['ok']),
        ];
        // Opcionales (fase 2A): repeticiones en reserva, día en que se marcó e identificador del ejercicio
        if (preg_match('/^(10|\d)$/', $txt($v['rir'] ?? ''))) $clean[$k]['rir'] = $txt($v['rir']);
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $txt($v['f'] ?? ''))) $clean[$k]['f'] = $txt($v['f']);
        if (preg_match('/^[a-z0-9-]{2,32}$/', $txt($v['ej'] ?? ''))) $clean[$k]['ej'] = $txt($v['ej']);
    }
    return $clean;
}

/** Una rutina guardada: días con ejercicios en forma de lista [nombre, músculo, series, reps, rir, tempo, descanso, técnica, alternativa, …]. */
function rutina_valida($c): bool {
    if (!is_array($c) || !isset($c['dias']) || !is_array($c['dias']) || count($c['dias']) < 1 || count($c['dias']) > 7) return false;
    foreach ($c['dias'] as $d) {
        if (!is_array($d) || !isset($d['ex']) || !is_array($d['ex']) || count($d['ex']) > 14) return false;
        foreach ($d['ex'] as $x) {
            if (!is_array($x) || !array_is_list($x) || count($x) < 9 || count($x) > 12) return false;
            if (!is_string($x[0]) || $x[0] === '' || !is_numeric($x[2]) || $x[2] < 1 || $x[2] > 12) return false;
            foreach ($x as $celda) if (!(is_scalar($celda) || $celda === null) || strlen((string)$celda) > 1200) return false;
        }
    }
    return true;
}

/**
 * Combina por campos un cambio con lo que hay en la cuenta, sabiendo de qué partió el dispositivo ($base).
 * Lo que solo cambió un lado se conserva; si ambos cambiaron el mismo campo a cosas distintas devuelve null (choque).
 */
function combinar(?array $base, array $cuenta, array $nuevo): ?array {
    $v = fn($x) => $x === null || $x === false ? '' : $x;
    $out = [];
    foreach (array_keys($cuenta + $nuevo + (array)$base) as $k) {
        $b = $v($base[$k] ?? null); $c = $v($cuenta[$k] ?? null); $n = $v($nuevo[$k] ?? null);
        if ($n == $c) $usar = $cuenta;
        elseif ($n == $b) $usar = $cuenta;
        elseif ($c == $b) $usar = $nuevo;
        else return null;
        if (array_key_exists($k, $usar)) $out[$k] = $usar[$k];
    }
    return $out;
}

/** Aplica cambios (no reemplaza) sobre el plan guardado {custom, over, body}. Devuelve null si algo no es válido. */
function fusionar_plan(array $actual, array $cambios): ?array {
    $custom = $actual['custom'] ?? null;
    if (array_key_exists('custom', $cambios)) {
        $custom = $cambios['custom'];
        if ($custom !== null && !rutina_valida($custom)) return null;
    }
    $over = (array)($actual['over'] ?? []);
    $poner = $cambios['over_set'] ?? $cambios['over'] ?? [];
    if (!is_array($poner)) return null;
    foreach ($poner as $k => $v) {
        if (!is_string($k) || strlen($k) > 40 || strlen((string)json_encode($v)) > 3000) return null;
        $over[$k] = $v;
    }
    foreach ((array)($cambios['over_del'] ?? []) as $k) if (is_string($k)) unset($over[$k]);
    if (count($over) > 1500) return null;

    $body = [];
    foreach (array_merge((array)($actual['body'] ?? []), array_values((array)($cambios['body_set'] ?? $cambios['body'] ?? []))) as $m) if ($r = medicion($m)) $body[$r['d']] = $r;
    foreach ((array)($cambios['body_del'] ?? []) as $d) if (is_string($d)) unset($body[$d]);
    ksort($body);
    $plan = ['custom' => $custom, 'over' => (object)$over, 'body' => array_values($body)];
    if (isset($actual['rid'])) $plan['rid'] = $actual['rid'];   // identifica el último reinicio aplicado
    return $plan;
}

/** Notas, ajustes y mediciones: quita de $cambios lo que choca con la cuenta y devuelve qué hay ahora en cada una.
 *  (La respuesta sigue llamándose notas_actuales para no romper la app en caché.) */
function resolver_plan(array $guardado, array &$cambios): array {
    if (!isset($cambios['base_over']) && !isset($cambios['base_body'])) return [];
    $choques = []; $actuales = []; $chBody = []; $bodyActual = [];
    $over = (array)($guardado['over'] ?? []);
    foreach ((array)($cambios['base_over'] ?? []) as $k => $b) {
        if (!preg_match(OVER_FUSIONABLE, (string)$k)) continue;
        $c = isset($over[$k]) ? (array)$over[$k] : null;
        $borra = in_array($k, (array)($cambios['over_del'] ?? []), true);
        $n = $borra ? [] : (array)($cambios['over_set'][$k] ?? []);
        $m = combinar(is_array($b) ? $b : null, $c ?? [], $n);
        if ($m !== null) { $actuales[$k] = $borra && !$m ? null : $m; if (!$borra) $cambios['over_set'][$k] = $m; elseif ($m) { $cambios['over_del'] = array_values(array_diff((array)$cambios['over_del'], [$k])); } continue; }
        $choques[$k] = $c; $actuales[$k] = $c; unset($cambios['over_set'][$k]);
        if ($borra) $cambios['over_del'] = array_values(array_diff((array)$cambios['over_del'], [$k]));
    }
    $body = [];
    foreach ((array)($guardado['body'] ?? []) as $x) if (is_array($x) && isset($x['d'])) $body[$x['d']] = $x;
    foreach ((array)($cambios['base_body'] ?? []) as $d => $b) {
        foreach ((array)($cambios['body_set'] ?? []) as $i => $x) {
            if (!is_array($x) || ($x['d'] ?? null) !== (string)$d || !($limpio = medicion($x))) continue;
            $c = isset($body[$d]) ? medicion($body[$d]) : null;
            $m = $c === null ? $limpio : combinar(is_array($b) ? (medicion($b) ?: null) : null, $c, $limpio);
            if ($m === null) { $chBody[$d] = $c; $bodyActual[$d] = $c; unset($cambios['body_set'][$i]); }
            else { $cambios['body_set'][$i] = $m; $bodyActual[$d] = $m; }
        }
    }
    return ($actuales ? ['notas_actuales' => $actuales] : []) + ($choques ? ['conflictos_plan' => $choques] : [])
        + ($bodyActual ? ['body_actual' => $bodyActual] : []) + ($chBody ? ['conflictos_body' => $chBody] : []);
}

function leer_semana(PDO $pdo, int $uid, int $semana): array {
    $s = $pdo->prepare('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = ?' . for_update());
    $s->execute([$uid, $semana]);
    return (array)json_decode((string)$s->fetchColumn(), true);
}

function escribir_semana(PDO $pdo, int $uid, int $semana, $datos): void {
    $json = json_encode($datos, JSON_UNESCAPED_UNICODE);
    if (strlen($json) > 150000) throw new LengthException('Datos demasiado grandes');
    $s = $pdo->prepare('SELECT 1 FROM progreso WHERE usuario_id = ? AND semana = ?');
    $s->execute([$uid, $semana]);
    if ($s->fetchColumn()) $pdo->prepare('UPDATE progreso SET datos = ?, actualizado = ? WHERE usuario_id = ? AND semana = ?')->execute([$json, now(), $uid, $semana]);
    else $pdo->prepare('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, ?, ?, ?)')->execute([$uid, $semana, $json, now()]);
}

/** Guarda una copia de todo el registro actual antes de reemplazarlo. */
function copiar_a_historial(PDO $pdo, int $uid, int $gen, string $motivo): void {
    $s = $pdo->prepare('SELECT semana, datos FROM progreso WHERE usuario_id = ? ORDER BY semana');
    $s->execute([$uid]);
    $todo = [];
    foreach ($s as $f) $todo['w' . $f['semana']] = json_decode($f['datos']);
    if ($medidas = mediciones_todas($pdo, $uid)) {
        $todo['w0'] ??= (object)['custom' => null, 'over' => (object)[]];
        $todo['w0']->body = $medidas;
    }
    if (!$todo) return;
    $pdo->prepare('INSERT INTO progreso_historial (usuario_id, gen, motivo, datos, creado) VALUES (?, ?, ?, ?, ?)')
        ->execute([$uid, $gen, $motivo, json_encode($todo, JSON_UNESCAPED_UNICODE), now()]);
    $ids = $pdo->prepare('SELECT id FROM progreso_historial WHERE usuario_id = ? ORDER BY id DESC');
    $ids->execute([$uid]);
    foreach (array_slice($ids->fetchAll(PDO::FETCH_COLUMN), HISTORIAL_MAX) as $viejo) $pdo->prepare('DELETE FROM progreso_historial WHERE id = ?')->execute([$viejo]);
}

/** Reemplaza todo el registro (dentro de una transacción). Devuelve la nueva generación. */
function reemplazar_registro(PDO $pdo, int $uid, int $gen, array $semanas, array $plan, string $motivo, ?array $medidas = null): int {
    mediciones_desde_plan($pdo, $uid);
    copiar_a_historial($pdo, $uid, $gen, $motivo);
    if ($medidas !== null) mediciones_reemplazar($pdo, $uid, $medidas);   // null = no se tocan
    $plan['body'] = [];
    $pdo->prepare('DELETE FROM progreso WHERE usuario_id = ?')->execute([$uid]);
    foreach ($semanas as $w => $sets) if ($sets) escribir_semana($pdo, $uid, (int)$w, (object)$sets);
    escribir_semana($pdo, $uid, 0, $plan);
    $pdo->prepare('UPDATE usuarios SET gen = ? WHERE id = ?')->execute([$gen + 1, $uid]);
    return $gen + 1;
}

/** Procesa un POST de la app. Devuelve [código HTTP, respuesta]. */
function guardar_progreso(int $uid, array $in): array {
    return db_tx(function (PDO $pdo) use ($uid, $in): array {
        $s = $pdo->prepare('SELECT gen FROM usuarios WHERE id = ?' . for_update());   // ordena las escrituras de este usuario
        $s->execute([$uid]);
        $gen = (int)$s->fetchColumn();
        // Historial: unión de registros, no depende de la generación
        if (array_key_exists('hist', $in)) {
            if (!is_array($in['hist'])) return [422, ['error' => 'Datos inválidos']];
            if (count($in['hist']) > ENTRENOS_POR_ENVIO) return [413, ['error' => 'Envía el historial en tandas más pequeñas.']];
            // Un dispositivo que no vio el último borrado no puede devolver las marcas de cansancio
            $alDia = (int)($in['recup_marca'] ?? 0) >= marca_de($uid, 'recup_borrado');
            $sinSitio = guardar_entrenos($pdo, $uid, $in['hist'], false, true, $alDia);
            return [200, ['ok' => true, 'gen' => $gen, 'hist_total' => entrenos_total($pdo, $uid), 'hist_max' => entrenos_max()] + ($sinSitio ? ['rechazadas' => $sinSitio] : [])];
        }
        // Reinicio repetido porque se perdió la respuesta: ya está aplicado
        $rid = is_string($in['rid'] ?? null) && preg_match('/^[a-z0-9]{8,40}$/', $in['rid']) ? $in['rid'] : '';
        if (!empty($in['reset']) && $rid !== '' && (leer_semana($pdo, $uid, 0)['rid'] ?? '') === $rid) return [200, ['ok' => true, 'gen' => $gen, 'ya' => true]];
        if ((int)($in['gen'] ?? 0) !== $gen) return [409, ['error' => 'Tu registro se reinició en otro dispositivo.', 'stale' => true, 'gen' => $gen]];

        $salud = consentimiento_salud($uid);
        $recup = consentimiento_recup($uid);
        if (!empty($in['reset'])) {
            // Medidas: solo se sustituyen si las manda un dispositivo que las veía y con permiso (importar un archivo).
            // La app actual no las envía al reiniciar: viajan aparte y aquí no se tocan.
            mediciones_desde_plan($pdo, $uid);
            $entrante = is_array($in['plan'] ?? null) ? $in['plan'] : [];
            $traeMedidas = $salud && !empty($in['salud']) && array_key_exists('body', $entrante);
            if (!$salud) unset($entrante['body'], $entrante['body_set']);
            $base = [];
            // Igual con las respuestas de recuperación: sin permiso no entran, y las que había se conservan
            if (!$recup) { unset($entrante['over_set']); if (isset($entrante['over'])) $entrante['over'] = sin_recuperacion((array)$entrante['over']); }
            // (lo marcado al llegar, ready|, es de las semanas que se reinician y no se arrastra al registro nuevo)
            if (!$recup || empty($in['recup'])) $base['over'] = array_filter((array)(leer_semana($pdo, $uid, 0)['over'] ?? []), fn($k) => es_recuperacion($k) && !str_starts_with((string)$k, 'ready|'), ARRAY_FILTER_USE_KEY);
            if (!$salud && plan_derivado_de_salud($entrante['custom'] ?? null)) $entrante['custom'] = plan_sin_salud($entrante['custom']);
            $plan = fusionar_plan($base, $entrante);
            if ($plan === null || !is_array($in['semanas'] ?? [])) return [422, ['error' => 'Rutina inválida']];
            $semanas = [];
            foreach (($in['semanas'] ?? []) as $k => $sets) {
                $w = (int)ltrim((string)$k, 'w');
                if ($w >= 1 && $w <= SEMANAS_MAX) $semanas[$w] = limpiar_series($sets);
            }
            if ($rid !== '') $plan['rid'] = $rid;
            archivar_registro($pdo, $uid);
            return [200, ['ok' => true, 'gen' => reemplazar_registro($pdo, $uid, $gen, $semanas, $plan, 'reinicio', $traeMedidas ? $plan['body'] : null)]];
        }

        $semana = (int)($in['semana'] ?? -1);
        if ($semana < 0 || $semana > SEMANAS_MAX) return [422, ['error' => 'Datos inválidos']];
        if ($semana === 0) {
            if (!is_array($in['plan'] ?? null)) return [422, ['error' => 'Datos inválidos']];
            $cambios = $in['plan']; $sin = false;
            if (!$salud && (!empty($cambios['body_set']) || !empty($cambios['body']))) { unset($cambios['body_set'], $cambios['body']); $sin = true; }
            if (!$salud && plan_derivado_de_salud($cambios['custom'] ?? null)) { $cambios['custom'] = plan_sin_salud($cambios['custom']); $sin = true; }
            $sinRecup = false;
            if (!$recup) {
                foreach (['over_set', 'over'] as $c) if (isset($cambios[$c]) && is_array($cambios[$c])) { $n = count($cambios[$c]); $cambios[$c] = sin_recuperacion($cambios[$c]); $sinRecup = $sinRecup || count($cambios[$c]) < $n; }
                if (isset($cambios['over_del'])) $cambios['over_del'] = array_values(array_filter((array)$cambios['over_del'], fn($k) => !is_string($k) || !es_recuperacion($k)));
            }
            mediciones_desde_plan($pdo, $uid);
            $guardado = leer_semana($pdo, $uid, 0);
            if (isset($cambios['base_body'])) $guardado['body'] = array_values(mediciones_de($pdo, $uid, array_keys((array)$cambios['base_body'])));
            $extra = resolver_plan($guardado, $cambios);
            $poner = array_values((array)($cambios['body_set'] ?? $cambios['body'] ?? [])); $quitar = array_values((array)($cambios['body_del'] ?? []));
            unset($cambios['body_set'], $cambios['body'], $cambios['body_del'], $guardado['body']);
            $plan = fusionar_plan($guardado, $cambios);
            if ($plan === null) return [422, ['error' => 'Rutina inválida']];
            escribir_semana($pdo, $uid, 0, $plan);
            if ($fuera = mediciones_guardar($pdo, $uid, $poner, $quitar)) {
                $extra['mediciones_rechazadas'] = $fuera; $extra['mediciones_max'] = mediciones_max();
                foreach ($fuera as $d) unset($extra['body_actual'][$d]);   // no están en la cuenta
            }
            return [200, ['ok' => true, 'gen' => $gen] + $extra + ($sin ? ['sin_consentimiento' => true] : []) + ($sinRecup ? ['sin_permiso_recup' => true] : [])];
        } else {
            if (!is_array($in['sets'] ?? null)) return [422, ['error' => 'Datos inválidos']];
            $nuevas = limpiar_series($in['sets']);
            $actual = leer_semana($pdo, $uid, $semana);
            $base = is_array($in['base'] ?? null) ? $in['base'] : null;   // los dispositivos anteriores no la envían
            $choques = [];
            foreach ($nuevas as $k => $v) {
                if ($base !== null && array_key_exists($k, $base) && isset($actual[$k])) {
                    $b = is_array($base[$k]) ? (limpiar_series([$k => $base[$k]])[$k] ?? null) : null;
                    $m = combinar($b, (array)$actual[$k], $v);
                    if ($m === null) { $choques[$k] = $actual[$k]; continue; }
                    $v = $m;
                }
                $actual[$k] = $v;
            }
            if ($nuevas) escribir_semana($pdo, $uid, $semana, (object)$actual);
            if ($base !== null) return [200, ['ok' => true, 'gen' => $gen, 'semana_actual' => (object)$actual] + ($choques ? ['conflictos' => $choques] : [])];
        }
        return [200, ['ok' => true, 'gen' => $gen]];
    });
}
