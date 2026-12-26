<?php
declare(strict_types=1);
// Medidas corporales: una fila por día. Tope explícito (se avisa, no se recorta) y lectura por páginas.
// Son datos de salud: quien llama comprueba el consentimiento.

function mediciones_max(): int { return max(1, (int)cfg('mediciones_max', 3660)); }       // diez años a diario
function mediciones_pagina(): int { return max(1, min(2000, (int)cfg('mediciones_pagina', 500))); }
function mediciones_total(PDO $pdo, int $uid): int { $s = $pdo->prepare('SELECT COUNT(*) FROM mediciones WHERE usuario_id = ?'); $s->execute([$uid]); return (int)$s->fetchColumn(); }

function medicion($m): ?array {
    if (!is_array($m) || !isset($m['d'], $m['kg']) || !is_string($m['d']) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $m['d']) || !is_numeric($m['kg'])) return null;
    $row = ['d' => $m['d'], 'kg' => round((float)$m['kg'], 1)];
    foreach (['c', 'p', 'b', 'm'] as $k) if (isset($m[$k]) && is_numeric($m[$k])) $row[$k] = round((float)$m[$k], 1);
    return $row;
}

/** Las de las fechas pedidas, como [fecha => medición]. */
function mediciones_de(PDO $pdo, int $uid, array $fechas): array {
    $out = []; $s = $pdo->prepare('SELECT datos FROM mediciones WHERE usuario_id = ? AND fecha = ?');
    foreach ($fechas as $d) { $s->execute([$uid, (string)$d]); $j = $s->fetchColumn(); $s->closeCursor(); if ($j !== false && ($m = medicion(json_decode((string)$j, true)))) $out[$m['d']] = $m; }
    return $out;
}
function mediciones_todas(PDO $pdo, int $uid): array {
    $s = $pdo->prepare('SELECT datos FROM mediciones WHERE usuario_id = ? ORDER BY fecha'); $s->execute([$uid]);
    return array_values(array_filter(array_map(fn($j) => medicion(json_decode((string)$j, true)), $s->fetchAll(PDO::FETCH_COLUMN))));
}
/** Página hacia atrás: las más recientes anteriores a $antes, en orden. Devuelve [lista, fecha desde la que seguir | null]. */
function mediciones_pagina_de(int $uid, string $antes = ''): array {
    $n = mediciones_pagina();
    $s = db()->prepare('SELECT datos FROM mediciones WHERE usuario_id = ? AND fecha < ? ORDER BY fecha DESC LIMIT ' . ($n + 1));
    $s->execute([$uid, $antes === '' ? '9999-99-99' : $antes]);
    $filas = array_values(array_filter(array_map(fn($j) => medicion(json_decode((string)$j, true)), $s->fetchAll(PDO::FETCH_COLUMN))));
    $mas = count($filas) > $n; if ($mas) array_pop($filas);
    return [array_reverse($filas), $mas ? $filas[count($filas) - 1]['d'] : null];
}

/** Añade, corrige y quita. Devuelve las fechas nuevas que NO se guardaron por el tope. Dentro de una transacción. */
function mediciones_guardar(PDO $pdo, int $uid, array $poner, array $borrar = [], bool $conTope = true): array {
    foreach ($borrar as $d) if (is_string($d)) $pdo->prepare('DELETE FROM mediciones WHERE usuario_id = ? AND fecha = ?')->execute([$uid, $d]);
    $total = mediciones_total($pdo, $uid); $max = mediciones_max(); $fuera = [];
    $hay = $pdo->prepare('SELECT 1 FROM mediciones WHERE usuario_id = ? AND fecha = ?');
    foreach ($poner as $x) {
        if (!($m = medicion($x))) continue;
        $hay->execute([$uid, $m['d']]); $existe = $hay->fetchColumn() !== false; $hay->closeCursor();
        $json = json_encode($m);
        if ($existe) { $pdo->prepare('UPDATE mediciones SET datos = ?, actualizado = ? WHERE usuario_id = ? AND fecha = ?')->execute([$json, now(), $uid, $m['d']]); continue; }
        if ($conTope && $total >= $max) { $fuera[] = $m['d']; continue; }
        $pdo->prepare('INSERT INTO mediciones (usuario_id, fecha, datos, actualizado) VALUES (?, ?, ?, ?)')->execute([$uid, $m['d'], $json, now()]);
        $total++;
    }
    return $fuera;
}
/** Sustituye todas (importar un archivo o recuperar una copia): no se recorta nada. */
function mediciones_reemplazar(PDO $pdo, int $uid, array $lista): void {
    $pdo->prepare('DELETE FROM mediciones WHERE usuario_id = ?')->execute([$uid]);
    mediciones_guardar($pdo, $uid, $lista, [], false);
}

/**
 * Hasta la fase 3 vivían dentro del plan (progreso, semana 0). Se mueven a su tabla sin perder ninguna.
 * El plan solo las tiene si aún no se migró o si la versión anterior volvió a escribir: mandan esas. Dentro de una transacción.
 */
function mediciones_desde_plan(PDO $pdo, int $uid): void {
    $s = $pdo->prepare('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0' . for_update()); $s->execute([$uid]);
    $j = $s->fetchColumn(); $s->closeCursor();
    if ($j === false) return;
    $plan = json_decode((string)$j);
    if (!is_object($plan) || empty($plan->body) || !is_array($plan->body)) return;
    mediciones_guardar($pdo, $uid, json_decode((string)json_encode($plan->body), true), [], false);
    $plan->body = [];
    $pdo->prepare('UPDATE progreso SET datos = ? WHERE usuario_id = ? AND semana = 0')->execute([json_encode($plan, JSON_UNESCAPED_UNICODE), $uid]);
}
/** Solo lee el plan si hace falta moverlas (se usa en las lecturas, fuera de una transacción). */
function mediciones_al_dia(int $uid): void {
    $s = db()->prepare("SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0"); $s->execute([$uid]);
    $j = $s->fetchColumn(); $s->closeCursor();
    if ($j === false || empty(json_decode((string)$j)->body)) return;
    db_tx(fn(PDO $pdo) => mediciones_desde_plan($pdo, $uid));
}
