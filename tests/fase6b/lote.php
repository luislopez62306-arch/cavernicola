<?php
// Lee perfiles por la entrada estándar y devuelve la rutina, los problemas y las reglas que da el servidor.
require __DIR__ . '/../../forja-app/src/motor_rutinas.php';
$m = MotorRutinas::deArchivos();
foreach (json_decode(stream_get_contents(STDIN), true) as $p) { $r = $m->generar($p); echo json_encode([$r, $m->validar($r, $p), $m->reglasTexto($p)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n"; }
