<?php
// Descarga todos los datos del usuario en JSON (derecho de acceso / portabilidad).
require __DIR__ . '/../src/bootstrap.php';
$u = require_login();
if (limite_sumar('exportar', (string)$u['id'], 600) > 20) { http_response_code(429); exit('Demasiadas descargas. Espera unos minutos.'); }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') redirect('cuenta.php');
csrf_check($_POST['csrf'] ?? null);
if (post_str('que') === 'fotos') {   // derecho de acceso: también si retiró la autorización de mostrarlas
    require_once __DIR__ . '/../src/fotos.php'; session_write_close();
    header('Content-Type: application/zip'); header('Content-Disposition: attachment; filename="forja-mis-fotos-' . date('Y-m-d') . '.zip"'); header('Cache-Control: no-store');
    fotos_zip((int)$u['id']); exit;
}
$q = function (string $sql) use ($u): array { $s = db()->prepare($sql); $s->execute([$u['id']]); return $s->fetchAll(); };
$dec = fn(array $rows) => array_map(function ($r) { if (isset($r['datos'])) $r['datos'] = json_decode($r['datos'], true); if (isset($r['parametros'])) $r['parametros'] = json_decode($r['parametros'], true) ?? $r['parametros']; return $r; }, $rows);
$out = [
    'exportado' => now(),
    'cuenta' => ['nombre' => $u['nombre'], 'email' => $u['email'], 'plan' => $u['plan'] ?? 'free', 'pro_hasta' => $u['pro_hasta'] ?? null, 'creado' => $u['creado'] ?? null, 'correo_estado' => $u['email_estado'], 'correo_verificado_en' => $u['verificado_en']],
    'progreso' => $dec($q('SELECT semana, datos, actualizado FROM progreso WHERE usuario_id = ? ORDER BY semana')),
    'mediciones' => (function (int $uid) { require_once __DIR__ . '/../src/mediciones.php'; mediciones_al_dia($uid); return mediciones_todas(db(), $uid); })((int)$u['id']),
    'copias_anteriores' => $dec($q('SELECT gen, motivo, datos, creado FROM progreso_historial WHERE usuario_id = ? ORDER BY id')),
    'consentimientos' => $q('SELECT tipo, version, otorgado, creado FROM consentimientos WHERE usuario_id = ? ORDER BY id'),
    'historial_ejercicios' => ($marca = 'historial-' . bin2hex(random_bytes(12))),   // se escribe aparte, por tandas
    'alimentacion_y_descanso' => ($marca2 = 'registros-' . bin2hex(random_bytes(12))),   // también por tandas
    'fotografias' => $q('SELECT id, fecha, vista, ancho, alto, bytes, creado FROM fotos WHERE usuario_id = ? ORDER BY fecha, id'),   // los archivos se descargan aparte, en ZIP
    'consumo_ia' => $q('SELECT tipo, estado, modelo, tokens_entrada, tokens_salida, error, creado FROM ia_consumo WHERE usuario_id = ? ORDER BY id'),
    'coach' => [
        'mensajes' => $q('SELECT rol, texto, fuente, creado FROM coach_mensajes WHERE usuario_id = ? ORDER BY id'),
        'memoria' => $q('SELECT texto, creado FROM coach_memoria WHERE usuario_id = ? ORDER BY id'),
        'propuestas' => $dec($q('SELECT datos, estado, creado FROM coach_propuestas WHERE usuario_id = ? ORDER BY id')),
        'preferencias' => $dec($q('SELECT datos FROM coach_perfil WHERE usuario_id = ?')),
    ],
    'cobros' => $q('SELECT tipo, importe, moneda, creado FROM pagos WHERE usuario_id = ? ORDER BY creado'),
    'dias_de_uso' => array_column($q('SELECT dia FROM actividad WHERE usuario_id = ? ORDER BY dia'), 'dia'),
    'rutinas' => $dec($q('SELECT id, origen, parametros, datos, creado FROM rutinas WHERE usuario_id = ? ORDER BY creado')),
];
header('Content-Type: application/json; charset=utf-8');
header('Content-Disposition: attachment; filename="forja-mis-datos-' . date('Y-m-d') . '.json"');
header('Cache-Control: no-store');
// El historial puede ser largo: se escribe por tandas para no cargarlo entero en memoria
$fmt = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;
[$antes, $despues] = explode('"' . $marca . '"', (string)json_encode($out, $fmt | JSON_PRETTY_PRINT), 2);
echo $antes, '[';
$s = db()->prepare('SELECT clave, datos, actualizado FROM entrenos WHERE usuario_id = ? AND clave > ? ORDER BY clave LIMIT 1000');
for ($desde = '', $coma = ''; ; ) {
    $s->execute([$u['id'], $desde]); $filas = $s->fetchAll();
    foreach ($dec($filas) as $f) { echo $coma, "\n        ", json_encode($f, $fmt); $coma = ','; }
    if (count($filas) < 1000) break;
    $desde = $filas[999]['clave'];
}
echo "\n    ]";
[$antes, $despues] = explode('"' . $marca2 . '"', $despues, 2);
echo $antes, '[';
$s = db()->prepare('SELECT modulo, clave, datos, actualizado FROM registros WHERE usuario_id = ? AND modulo = ? AND clave > ? ORDER BY clave LIMIT 1000');
$coma = '';
foreach (['nutri', 'desc'] as $m) for ($desde = ''; ; ) {
    $s->execute([$u['id'], $m, $desde]); $filas = $s->fetchAll();
    foreach ($dec($filas) as $f) { echo $coma, "\n        ", json_encode($f, $fmt); $coma = ','; }
    if (count($filas) < 1000) break;
    $desde = $filas[999]['clave'];
}
echo "\n    ]", $despues;
