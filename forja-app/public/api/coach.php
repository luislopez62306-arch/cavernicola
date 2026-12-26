<?php
// Coach conversacional.
// GET  → estado, conversación, memoria y propuestas pendientes
// POST (cabecera X-CSRF) → {"accion": mensaje|semana|explicar|propuesta|memoria_*|perfil|consentir|borrar_chat, …}
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/coach.php';
$u = current_user();
if (!$u) json_out(['error' => 'Inicia sesión de nuevo.'], 401);
$uid = (int)$u['id'];
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    session_write_close();
    $disp = ia_available($u);
    json_out([
        'consentimiento' => consentimiento($uid, 'coach', COACH_VERSION), 'texto_consentimiento' => COACH_TEXTO,
        'ia' => ['disponible' => $disp], 'perfil' => coach_perfil($uid), 'memoria' => coach_memoria($uid),
        'mensajes' => coach_mensajes($uid), 'propuestas' => coach_propuestas($uid), 'modulos' => coach_permisos($uid),
    ]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Método no permitido'], 405);
csrf_check($_SERVER['HTTP_X_CSRF'] ?? null);
if (limite_sumar('coach', (string)$uid, 60) > 40) json_out(['error' => 'Demasiados mensajes seguidos. Espera un minuto.'], 429);

$raw = file_get_contents('php://input', false, null, 0, 200001);
if (strlen($raw) > 200000) json_out(['error' => 'Datos demasiado grandes'], 413);
$in = json_decode($raw, true);
if (!is_array($in) || !is_string($in['accion'] ?? null)) json_out(['error' => 'Datos inválidos'], 422);
[$codigo, $resp] = in_array($in['accion'], ['mensaje', 'semana', 'explicar'], true) ? coach_turno($u, $in['accion'], $in) : coach_accion($u, $in['accion'], $in);
json_out($resp, $codigo);
