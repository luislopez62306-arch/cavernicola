<?php
// Fotografías privadas de progreso. Ver src/fotos.php.
// GET            → {permitido, fotos, total, max, bytes, max_bytes}
// GET  ?id=…     → la imagen, solo para su dueño
// POST foto, fecha, vista (multipart)  ·  POST {accion:'borrar', id}  ·  POST {accion:'permitir', acepto:true}   (cabecera X-CSRF)
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/fotos.php';
$u = current_user();
if (!$u) json_out(['error' => 'Inicia sesión de nuevo.'], 401);
$uid = (int)$u['id'];
header('Cache-Control: private, no-store');

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    session_write_close();
    if (isset($_GET['id'])) {
        if (!($r = foto_de($uid, $_GET['id']))) json_out(['error' => 'No encontrada'], 404);   // ajena, borrada o sin permiso: la misma respuesta
        header('Content-Type: image/jpeg'); header('Content-Length: ' . filesize($r)); header('Content-Disposition: inline; filename="foto.jpg"');
        header('X-Content-Type-Options: nosniff'); header('Cross-Origin-Resource-Policy: same-origin'); header("Content-Security-Policy: default-src 'none'; sandbox");
        readfile($r); exit;
    }
    $si = fotos_permitido($uid); $l = fotos_lista($uid);
    json_out(['permitido' => $si, 'disponible' => fotos_problema() === '', 'fotos' => $si ? $l : [], 'total' => count($l), 'max' => fotos_max(), 'bytes' => array_sum(array_column($l, 'bytes')), 'max_bytes' => fotos_bytes_max()]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Método no permitido'], 405);
csrf_check($_SERVER['HTTP_X_CSRF'] ?? null);
session_write_close();
if (str_starts_with((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) {
    $in = json_decode((string)file_get_contents('php://input', false, null, 0, 2000), true); $a = is_array($in) ? ($in['accion'] ?? '') : '';
    if ($a === 'borrar') json_out(foto_borrar($uid, $in['id'] ?? null) ? ['ok' => true] : ['error' => 'No encontrada'], 200);
    if ($a !== 'permitir' || ($in['acepto'] ?? null) !== true) json_out(['error' => 'Marca la casilla para continuar.'], 422);
    if (limite_sumar('salud', (string)$uid, 900) > 30) json_out(['error' => 'Demasiados cambios seguidos. Espera unos minutos.'], 429);
    if (!fotos_permitido($uid)) consentimiento_registrar($uid, true, 'fotos');
    json_out(['ok' => true]);
}
if (!fotos_permitido($uid)) json_out(['error' => 'Falta tu autorización para guardar fotografías.', 'sin_permiso' => true], 403);
if (limite_sumar('fotos', (string)$uid, 3600) > 60) json_out(['error' => 'Demasiadas fotos seguidas. Espera un rato.'], 429);
$f = $_FILES['foto'] ?? null;
if (!is_array($f) || !is_string($f['tmp_name'] ?? null) || in_array($f['error'] ?? 1, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) json_out(['error' => 'La foto no llegó o pesa demasiado.'], 413);
if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) json_out(['error' => 'La foto no llegó completa. Inténtalo de nuevo.'], 422);
if (filesize($f['tmp_name']) > foto_subida_max()) json_out(['error' => 'La foto pesa demasiado.'], 413);
[$codigo, $r] = foto_guardar($uid, $f['tmp_name'], post_str('fecha'), post_str('vista'));
json_out($r, $codigo);
