<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/registros.php';
$u = require_login();
$p = plan_data();
// Datos compactos del plan para el navegador
$plan = [
    'dias' => array_map(fn($d) => [
        'n' => $d['n'], 't' => $d['titulo'], 's' => $d['subtitulo'], 'dur' => $d['duracion'], 'p' => $d['prioridad'],
        'obj' => $d['objetivo'], 'wu' => $d['calentamiento'], 'k' => $d['claves'], 'fin' => $d['finisher'], 'fr' => $d['frase'],
        'ex' => array_map(fn($x) => [$x['nombre'], $x['musculo'], $x['series'], $x['reps'], $x['rir'], $x['tempo'], $x['descanso'], $x['tecnica'], $x['alternativa'], (bool)($x['mejora'] ?? false), $x['tech'] ?? ''], $d['ejercicios']),
    ], $p['dias']),
    'sem' => array_map(fn($w) => [$w['semana'], $w['fase'], $w['detalle'], $w['intensidad']], $p['progresion']),
];
page_start('Mi plan', $u, ['#hoy' => 'Hoy', '#plan' => 'Entrenar', '#progreso' => 'Progreso', '#coach' => 'Coach', '#biblioteca' => 'Ejercicios', '#mas' => 'Más']);
?>
<main id="main">
<?php if (pago_fallido($u)): ?><div class="wrap" style="padding-top:20px"><div class="alert" role="alert">No pudimos cobrar tu suscripción. <a href="cuenta.php#suscripcion">Revisar el pago</a></div></div><?php endif; ?>
<?php if ($av = aviso_verificacion($u)): ?><div class="wrap" style="padding-top:20px"><?= $av ?></div><?php endif; ?>
<?php readfile(__DIR__ . '/../src/app_body.html'); ?>
<script id="plan-data" type="application/json"><?= json_encode($plan, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?></script>
<script nonce="<?= csp_nonce() ?>">window.FORJA_CSRF = <?= json_encode(csrf_token()) ?>; window.FORJA_UID = <?= (int)$u['id'] ?>; window.FORJA_COACH = true; window.FORJA_SALUD = <?= consentimiento_salud((int)$u['id']) ? 'true' : 'false' ?>; window.FORJA_RECUP = <?= consentimiento_recup((int)$u['id']) ? 'true' : 'false' ?>; window.FORJA_MODULOS = <?= json_encode(array_map(fn($m) => modulo_permitido((int)$u['id'], $m), array_combine(array_keys(MODULOS), array_keys(MODULOS)))) ?>; window.FORJA_TEXTOS = <?= json_encode(['nutri' => NUTRI_TEXTO, 'desc' => DESCANSO_TEXTO, 'fotos' => FOTOS_TEXTO], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?>; window.FORJA_MEDIDAS = <?= mediciones_guardadas((int)$u['id']) ?>;</script>
<script src="assets/app.js?v=25"></script>
<script src="assets/coach.js?v=25"></script>
<?php page_end();
