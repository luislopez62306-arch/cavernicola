<?php
declare(strict_types=1);
// Historial por ejercicio (tabla entrenos). Es una unión: se añade, se corrige o se quita un registro concreto;
// un reinicio, un bloque nuevo o un cambio de rutina nunca lo borran.

const ENTRENOS_MAX = 5000;          // por cuenta
const ENTRENOS_POR_ENVIO = 500;

/** Un registro {ej, n, f, s:[[kg, reps, rir|null]], …} con la clave "ejercicio|fecha|día", o null si no es válido. */
function entreno_limpio(string $clave, $e): ?array {
    if (!preg_match('/^([a-z0-9-]{2,32})\|(?:\d{4}-\d{2}-\d{2}|[AL][a-z0-9.]{1,24})\|\d{1,2}$/', $clave, $m) || !is_array($e) || ($e['ej'] ?? null) !== $m[1]) return null;
    $entero = fn($v, int $min, int $max) => is_int($v) && $v >= $min && $v <= $max ? $v : null;
    $txt = fn($v, int $n) => is_string($v) ? mb_substr($v, 0, $n) : '';
    $numero = fn($v) => is_int($v) || is_float($v);
    $series = [];
    foreach (array_slice(is_array($e['s'] ?? null) ? $e['s'] : [], 0, 20) as $s) {
        if (!is_array($s) || !isset($s[0], $s[1]) || !$numero($s[0]) || $s[0] < 0 || $s[0] > 500 || $entero($s[1], 1, 100) === null) continue;
        $rir = $s[2] ?? null;
        $series[] = [$s[0], $s[1], $numero($rir) && $rir >= 0 && $rir <= 10 ? $rir : null];
    }
    if (!$series) return null;
    $f = is_string($e['f'] ?? null) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $e['f']) ? $e['f'] : null;
    return ['ej' => $m[1], 'n' => $txt($e['n'] ?? '', 100), 'm' => $txt($e['m'] ?? '', 60), 'f' => $f,
        'w' => $entero($e['w'] ?? null, 1, 12), 'b' => $entero($e['b'] ?? null, 1, 999) ?? 1, 'd' => $entero($e['d'] ?? null, 1, 14),
        'obj' => is_string($e['obj'] ?? null) ? mb_substr($e['obj'], 0, 20) : null, 'np' => $entero($e['np'] ?? null, 1, 20),
        'dl' => empty($e['dl']) ? 0 : 1, 'c' => empty($e['c']) ? 0 : 1, 's' => $series];
}

/** Aplica {clave: registro | null}. Con $soloNuevos no pisa lo que ya existe. Debe llamarse dentro de una transacción. */
function guardar_entrenos(PDO $pdo, int $uid, array $mapa, bool $soloNuevos = false): void {
    $n = $pdo->prepare('SELECT COUNT(*) FROM entrenos WHERE usuario_id = ?'); $n->execute([$uid]);
    $total = (int)$n->fetchColumn();
    $hay = $pdo->prepare('SELECT 1 FROM entrenos WHERE usuario_id = ? AND clave = ?');
    foreach (array_slice($mapa, 0, ENTRENOS_POR_ENVIO, true) as $clave => $e) {
        $clave = (string)$clave;
        if ($e === null) { $pdo->prepare('DELETE FROM entrenos WHERE usuario_id = ? AND clave = ?')->execute([$uid, $clave]); continue; }
        if (!($limpio = entreno_limpio($clave, $e))) continue;
        $json = json_encode($limpio, JSON_UNESCAPED_UNICODE);
        $hay->execute([$uid, $clave]); $existe = (bool)$hay->fetchColumn(); $hay->closeCursor();
        if ($existe) { if (!$soloNuevos) $pdo->prepare('UPDATE entrenos SET datos = ?, actualizado = ? WHERE usuario_id = ? AND clave = ?')->execute([$json, now(), $uid, $clave]); continue; }
        if ($total >= ENTRENOS_MAX) continue;
        $pdo->prepare('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)')->execute([$uid, $clave, $json, now()]);
        $total++;
    }
}

function leer_entrenos(int $uid): object {
    $s = db()->prepare('SELECT clave, datos FROM entrenos WHERE usuario_id = ?'); $s->execute([$uid]);
    $out = new stdClass();
    foreach ($s as $f) $out->{$f['clave']} = json_decode($f['datos']);
    return $out;
}

/** Red de seguridad antes de un reinicio: anota lo registrado (con fecha) que ningún dispositivo archivó todavía. */
function archivar_registro(PDO $pdo, int $uid): void {
    $s = $pdo->prepare('SELECT semana, datos FROM progreso WHERE usuario_id = ? AND semana BETWEEN 1 AND 6'); $s->execute([$uid]);
    $mapa = [];
    foreach ($s->fetchAll() as $fila) {
        foreach ((array)json_decode($fila['datos'], true) as $k => $v) {
            $kg = str_replace(',', '.', trim((string)($v['kg'] ?? '')));   // vacío = sin lastre; un texto no es un peso
            if (empty($v['ok']) || empty($v['ej']) || empty($v['f']) || ($kg !== '' && !is_numeric($kg))) continue;
            $d = (int)explode('|', (string)$k)[0];
            $c = $v['ej'] . '|' . $v['f'] . '|' . $d;
            $mapa[$c] ??= ['ej' => $v['ej'], 'f' => $v['f'], 'w' => (int)$fila['semana'], 'd' => $d, 's' => []];
            $rir = isset($v['rir']) && $v['rir'] !== '' ? (int)$v['rir'] : null;
            $mapa[$c]['s'][] = [(float)$kg, (int)($v['r'] ?? 0), $rir];
        }
    }
    guardar_entrenos($pdo, $uid, $mapa, true);
}
