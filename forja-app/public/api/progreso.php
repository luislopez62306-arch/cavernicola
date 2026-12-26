<?php
// GET  → {"progreso": {"w0": plan, "w1": series, …}, "gen": N}
// POST → cambios (cabecera X-CSRF). Ver src/progreso.php:
//        {"semana":1..6,"gen":N,"sets":{…}}   {"semana":0,"gen":N,"plan":{…}}   {"reset":true,"gen":N,"semanas":{…},"plan":{…}}
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/progreso.php';
$u = current_user();
if (!$u) json_out(['error' => 'Inicia sesión de nuevo.'], 401);
$uid = (int)$u['id'];
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    session_write_close();
    if (isset($_GET['hist_desde'])) {   // siguientes páginas del historial
        [$hist, $mas] = leer_entrenos($uid, substr((string)$_GET['hist_desde'], 0, 80));
        json_out(['hist' => $hist, 'hist_mas' => $mas]);
    }
    if (isset($_GET['body_antes'])) {   // páginas anteriores de mediciones
        [$body, $antes] = consentimiento_salud($uid) ? mediciones_pagina_de($uid, substr((string)$_GET['body_antes'], 0, 10)) : [[], null];
        json_out(['body' => $body, 'body_antes' => $antes]);
    }
    mediciones_al_dia($uid);
    $st = db()->prepare('SELECT semana, datos FROM progreso WHERE usuario_id = ?');
    $st->execute([$uid]);
    $out = new stdClass();
    foreach ($st as $row) $out->{'w' . $row['semana']} = json_decode($row['datos']) ?: new stdClass();
    $g = db()->prepare('SELECT gen FROM usuarios WHERE id = ?'); $g->execute([$uid]);
    $salud = consentimiento_salud($uid);
    $resp = ['progreso' => $out, 'gen' => (int)$g->fetchColumn(), 'salud' => $salud];
    $resp['salud_borrada'] = marca_de($uid, 'salud_borrado');
    $resp['recup'] = consentimiento_recup($uid);
    $resp['recup_borrada'] = marca_de($uid, 'recup_borrado');
    if (!$resp['recup'] && isset($out->w0->over)) quitar_recuperacion($out->w0);   // no se muestran sin permiso
    [$resp['hist'], $resp['hist_mas']] = leer_entrenos($uid);
    $resp['hist_total'] = entrenos_total(db(), $uid); $resp['hist_max'] = entrenos_max();
    if (!$salud && isset($out->w0->custom)) {   // plan adoptado: se sirve sin la indicación de la molestia (lo guardado no cambia)
        $custom = json_decode((string)json_encode($out->w0->custom), true);
        if (plan_derivado_de_salud($custom)) $out->w0->custom = plan_sin_salud($custom);
    }
    if (!isset($out->w0)) $out->w0 = new stdClass();
    $resp['body_total'] = mediciones_total(db(), $uid);
    if ($salud) [$out->w0->body, $resp['body_antes']] = mediciones_pagina_de($uid);
    else { $resp['body_guardadas'] = $resp['body_total']; $out->w0->body = []; }   // no se muestra sin permiso
    json_out($resp);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Método no permitido'], 405);
csrf_check($_SERVER['HTTP_X_CSRF'] ?? null);
session_write_close();

$raw = file_get_contents('php://input', false, null, 0, 200001);
if (strlen($raw) > 200000) json_out(['error' => 'Datos demasiado grandes'], 413);
$in = json_decode($raw, true);
if (!is_array($in)) json_out(['error' => 'Datos inválidos'], 422);
try { [$codigo, $resp] = guardar_progreso($uid, $in); }
catch (LengthException $e) { json_out(['error' => $e->getMessage()], 413); }
json_out($resp, $codigo);
