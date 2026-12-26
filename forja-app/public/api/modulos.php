<?php
// Módulos opcionales (alimentación, descanso). Ver src/registros.php.
// GET  ?m=nutri[&desde=clave][&hasta=clave] → {permitido, registros, sigue, total, max, borrado}
// POST {m, marca, cambios:{clave:{v:datos|null, b:valor del que partió}}}   (cabecera X-CSRF)
// POST {m, accion:'permitir', acepto:true}   autorización dada desde la app, con el mismo texto que en la cuenta
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/registros.php';
$u = current_user();
if (!$u) json_out(['error' => 'Inicia sesión de nuevo.'], 401);
$uid = (int)$u['id'];
header('Cache-Control: no-store');
$corto = fn($s) => is_string($s) ? substr($s, 0, 60) : '';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    session_write_close();
    $m = $_GET['m'] ?? '';
    if (!is_string($m) || !isset(MODULOS[$m])) json_out(['error' => 'Módulo desconocido'], 404);
    $si = modulo_permitido($uid, $m);
    $r = ['permitido' => $si, 'total' => registros_total(db(), $uid, $m), 'max' => modulo_max($m), 'borrado' => marca_de($uid, MODULOS[$m]['tipo'] . '_borrado'), 'registros' => new stdClass(), 'sigue' => null];
    if ($si) { [$reg, $r['sigue']] = registros_pagina($uid, $m, $corto($_GET['desde'] ?? ''), $corto($_GET['hasta'] ?? '')); $r['registros'] = (object)$reg; }
    json_out($r);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Método no permitido'], 405);
csrf_check($_SERVER['HTTP_X_CSRF'] ?? null);
session_write_close();
$raw = file_get_contents('php://input', false, null, 0, 400001);
if (strlen($raw) > 400000) json_out(['error' => 'Datos demasiado grandes'], 413);
$in = json_decode($raw, true, 12);
$m = is_array($in) ? ($in['m'] ?? '') : '';
if (!is_string($m) || !isset(MODULOS[$m])) json_out(['error' => 'Datos inválidos'], 422);
if (($in['accion'] ?? '') === 'permitir') {
    if (($in['acepto'] ?? null) !== true) json_out(['error' => 'Marca la casilla para continuar.'], 422);
    if (limite_sumar('salud', (string)$uid, 900) > 30) json_out(['error' => 'Demasiados cambios seguidos. Espera unos minutos.'], 429);
    if (!modulo_permitido($uid, $m)) consentimiento_registrar($uid, true, MODULOS[$m]['tipo']);
    json_out(['ok' => true]);
}
if (!is_array($in['cambios'] ?? null) || !is_int($in['marca'] ?? null)) json_out(['error' => 'Datos inválidos'], 422);
[$codigo, $resp] = registros_guardar($uid, $m, $in['cambios'], $in['marca']);
json_out($resp, $codigo);
