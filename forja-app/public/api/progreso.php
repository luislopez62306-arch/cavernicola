<?php
// GET  → todo el progreso del usuario {"w1": {...}, ...}
// POST → guarda una semana: {"semana": 1..6, "sets": {...}} con cabecera X-CSRF
require __DIR__ . '/../../src/bootstrap.php';
$u = current_user();
if (!$u) json_out(['error' => 'Inicia sesión de nuevo.'], 401);
$uid = (int)$u['id'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $st = db()->prepare('SELECT semana, datos FROM progreso WHERE usuario_id = ?');
    $st->execute([$uid]);
    $out = new stdClass();
    foreach ($st as $row) $out->{'w' . $row['semana']} = json_decode($row['datos']) ?: new stdClass();
    json_out(['progreso' => $out]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Método no permitido'], 405);
csrf_check($_SERVER['HTTP_X_CSRF'] ?? null);

$raw = file_get_contents('php://input');
if (strlen($raw) > 200000) json_out(['error' => 'Datos demasiado grandes'], 413);
$in = json_decode($raw, true);
$semana = (int)($in['semana'] ?? -1);
$sets = $in['sets'] ?? null;
if ($semana < 0 || $semana > 6) json_out(['error' => 'Datos inválidos'], 422);
if ($semana === 0) {
    // Semana 0 = tu rutina personalizada y tus ajustes (series, reps, técnica, alternativa)
    $plan = $in['plan'] ?? null;
    if (!is_array($plan)) json_out(['error' => 'Datos inválidos'], 422);
    $custom = $plan['custom'] ?? null;
    if ($custom !== null) {
        if (!is_array($custom) || !isset($custom['dias']) || !is_array($custom['dias']) || count($custom['dias']) < 1 || count($custom['dias']) > 7) json_out(['error' => 'Rutina inválida'], 422);
        foreach ($custom['dias'] as $d) {
            if (!is_array($d) || !isset($d['ex']) || !is_array($d['ex']) || count($d['ex']) > 14) json_out(['error' => 'Rutina inválida'], 422);
        }
    }
    $over = $plan['over'] ?? [];
    if (!is_array($over)) json_out(['error' => 'Datos inválidos'], 422);
    $body = [];
    foreach (array_slice((array)($plan['body'] ?? []), -150) as $m) {
        if (!is_array($m) || !isset($m['d'], $m['kg']) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$m['d'])) continue;
        $row = ['d' => $m['d'], 'kg' => round((float)$m['kg'], 1)];
        foreach (['c', 'p', 'b', 'm'] as $k) if (isset($m[$k])) $row[$k] = round((float)$m[$k], 1);
        $body[] = $row;
    }
    $sets = ['custom' => $custom, 'over' => (object)$over, 'body' => $body];
    $json = json_encode($sets, JSON_UNESCAPED_UNICODE);
    if (strlen($json) > 150000) json_out(['error' => 'Datos demasiado grandes'], 413);
    $sets = null;
} elseif (!is_array($sets)) json_out(['error' => 'Datos inválidos'], 422);

// Limpia: claves "dia|ejercicio|serie" y valores {kg, r, ok} acotados
$clean = [];
foreach (($sets ?? []) as $k => $v) {
    if (!is_string($k) || !preg_match('/^\d{1,2}\|\d{1,2}\|\d{1,2}$/', $k) || !is_array($v)) continue;
    $clean[$k] = [
        'kg' => mb_substr(preg_replace('/[^0-9.,]/', '', (string)($v['kg'] ?? '')), 0, 7),
        'r' => mb_substr(preg_replace('/[^0-9]/', '', (string)($v['r'] ?? '')), 0, 3),
        'ok' => !empty($v['ok']),
    ];
}
if ($semana > 0) $json = json_encode((object)$clean, JSON_UNESCAPED_UNICODE);
$pdo = db();
$st = $pdo->prepare('SELECT 1 FROM progreso WHERE usuario_id = ? AND semana = ?');
$st->execute([$uid, $semana]);
if ($st->fetchColumn()) {
    $pdo->prepare('UPDATE progreso SET datos = ?, actualizado = ? WHERE usuario_id = ? AND semana = ?')->execute([$json, now(), $uid, $semana]);
} else {
    $pdo->prepare('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, ?, ?, ?)')->execute([$uid, $semana, $json, now()]);
}
json_out(['ok' => true]);
