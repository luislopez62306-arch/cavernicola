<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/generador.php';
$u = require_login();
$uid = (int)$u['id'];

$enviado = $_SERVER['REQUEST_METHOD'] === 'POST';
$guardado = perfil_guardado($uid);
// El envío manda; los favoritos y excluidos se eligen en la app. Una casilla sin marcar no llega: se distingue por el campo oculto.
$form = $_POST;
if (isset($form['completo'])) foreach (['prioridades', 'equipo', 'tecnicas'] as $k) $form[$k] = $form[$k] ?? [];
$params = gen_params($enviado ? $form + array_intersect_key($guardado, ['favoritos' => 1, 'excluidos' => 1]) : $guardado);
if (!consentimiento_recup($uid)) $params['recup'] = 'sin';
$motor = MotorRutinas::deArchivos(); $R = $motor->R;
$rutina = null;
$aviso = '';
$error = '';
$iaOk = ia_available($u);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $faltaPermiso = false;
    if ($params['les'] !== 'ninguna' && !consentimiento_salud($uid)) {
        if (post_str('consiente_salud') === '1') consentimiento_registrar($uid, true);
        else $faltaPermiso = true;   // nunca se ignora la lesión en silencio: no se genera
    }
    $pideIa = post_str('modo') === 'ia' && $iaOk && !$faltaPermiso;
    $ia = null;
    if ($pideIa) {
        require __DIR__ . '/../src/ia.php';
        session_write_close();   // la llamada tarda: no bloquear los guardados de la app mientras tanto
        $ia = generar_rutina_ia($uid, $params, ia_clave($_POST['clave_ia'] ?? null));
    }
    // Un envío repetido no crea otra rutina ni gasta cupo mensual
    $repetido = $ia && (($ia['ok'] && $ia['repetida']) || in_array($ia['motivo'] ?? '', ['en_curso', 'conflicto', 'ya_enviada'], true));
    $reserva = $faltaPermiso || $repetido ? null : reservar_rutina($u);
    if ($repetido) {
        if ($ia['ok']) $rutina = $ia['datos']; else $error = ia_mensaje($ia['motivo']);
    } elseif ($faltaPermiso) {
        $error = 'Para adaptar la rutina a tu molestia necesitamos que autorices el uso de ese dato (casilla bajo el campo).';
    } elseif ($reserva === null) {
        $error = 'Ya usaste tus ' . (int)cfg('free_monthly_routines', 3) . ' rutinas de este mes del plan gratis. Con Pro no tienes límite.';
    } else {
        $origen = 'reglas';
        try {
            if ($ia && $ia['ok']) { $rutina = $ia['datos']; $origen = 'ia'; }
            elseif ($ia) $aviso = ia_mensaje($ia['motivo']) . ' Generé tu rutina con las reglas del método.';
            $rutina ??= generar_rutina_reglas($params);
            db()->prepare('UPDATE rutinas SET origen = ?, parametros = ?, datos = ?, creado = ? WHERE id = ?')
                ->execute([$origen, json_encode($params), json_encode($rutina, JSON_UNESCAPED_UNICODE), now(), $reserva]);
            $rutinaId = $reserva;
        } catch (Throwable $e) {
            db()->prepare('DELETE FROM rutinas WHERE id = ?')->execute([$reserva]);   // no gastar cupo si falló
            throw $e;
        }
    }
}

$hist = db()->prepare("SELECT id, origen, datos, creado FROM rutinas WHERE usuario_id = ? AND origen <> 'reserva' ORDER BY creado DESC, id DESC LIMIT 10");
$hist->execute([$uid]);
$historial = $hist->fetchAll();
$lim = (int)cfg('free_monthly_routines', 3);
$usadas = routines_this_month($uid);

$opt = fn(string $name, string|int $val, string $label) => '<option value="' . e((string)$val) . '"' . ($params[$name] === $val ? ' selected' : '') . '>' . e($label) . '</option>';
page_start('Generador', $u);
?>
<main>
<section class="first" style="padding-block:56px">
  <div class="wrap">
    <?php coach_pestanas('rutina'); ?>
    <div class="sec-head">
      <div><div class="eyebrow">Generador</div><h2>Crea una rutina nueva</h2></div>
      <p class="mut">Las mismas reglas que en la app: volumen con límite, tiempo por sesión y solo ejercicios que puedes hacer con tu equipo.</p>
    </div>
    <div class="gen">
      <form class="panel" method="post">
        <?= csrf_field() ?><input type="hidden" name="clave_ia" value="<?= e(bin2hex(random_bytes(16))) ?>">
        <input type="hidden" name="completo" value="1">
        <div class="field"><label for="dias">Días por semana</label>
          <select id="dias" name="dias"><?php foreach ([2, 3, 4, 5, 6] as $d): ?><option value="<?= $d ?>"<?= $params['dias'] === $d ? ' selected' : '' ?>><?= $d ?> días</option><?php endforeach; ?></select></div>
        <div class="field"><label for="nivel">Nivel</label>
          <select id="nivel" name="nivel"><?php foreach ($R['niveles'] as $k => $l) echo $opt('nivel', $k, $l); ?></select></div>
        <div class="field"><label for="minutos">Tiempo por sesión</label>
          <select id="minutos" name="minutos"><?php foreach ($R['tiempo']['minutos'] as $m) echo $opt('minutos', $m, $m . ' minutos'); ?></select></div>
        <div class="field"><label for="objetivo">Objetivo</label>
          <select id="objetivo" name="objetivo"><?php foreach ($R['objetivos'] as $k => $o) echo $opt('objetivo', $k, $o['l']); ?></select></div>
        <?php $casillas = function (string $titulo, string $campo, array $ops, array $puestas, string $nota) { ?>
        <fieldset class="field varios"><legend><?= e($titulo) ?></legend><p class="tnote"><?= e($nota) ?></p>
          <?php foreach ($ops as $k => $l): ?><label class="mas-chk"><input type="checkbox" name="<?= e($campo) ?>[]" value="<?= e((string)$k) ?>"<?= in_array($k, $puestas, true) ? ' checked' : '' ?>><span><?= e($l) ?></span></label><?php endforeach; ?></fieldset>
        <?php };
        $casillas('Músculos prioritarios', 'prioridades', $R['musculos'], $params['prioridades'], 'Hasta 3; si marcas más cuentan los tres primeros.');
        $casillas('Equipo disponible', 'equipo', EQUIPO_TXT, $params['equipo'] ?? MotorRutinas::EQUIPO, 'Tu peso corporal siempre cuenta.'); ?>
        <details class="gen-mas"><summary>Más opciones: reparto, duración y técnicas</summary><div class="gen-mas-c">
          <div class="field"><label for="reparto">Reparto</label>
            <select id="reparto" name="reparto"><option value="auto">El que mejor encaje (recomendado)</option><?php foreach ($R['repartos'] as $k => $x) if ($k !== 'custom') echo $opt('reparto', $k, $x['l']); ?></select></div>
          <div class="field"><label for="semanas">Duración del bloque</label>
            <select id="semanas" name="semanas"><?php foreach (array_keys($R['periodos']) as $k) echo $opt('semanas', (int)$k, $k . ' semanas'); ?></select></div>
          <?php $casillas('Técnicas avanzadas', 'tecnicas', array_map(fn($t) => $t['l'], $R['tecnicas']), $params['tecnicas'], 'Apagadas de partida. Desde nivel intermedio, con tope por sesión y contando sus series.'); ?>
        </div></details>
        <?php if (consentimiento_recup($uid)): ?><div class="field"><label for="recup">¿Cómo te recuperas últimamente?</label>
          <select id="recup" name="recup"><?= $opt('recup', 'sin', 'Prefiero no decirlo') . $opt('recup', 'buena', 'Bien') . $opt('recup', 'media', 'Regular') . $opt('recup', 'baja', 'Mal') ?></select></div><?php endif; ?>
        <div class="field"><label for="les">Lesión o molestia</label>
          <select id="les" name="les"><?= $opt('les', 'ninguna', 'Ninguna') . $opt('les', 'rodilla', 'Rodilla') . $opt('les', 'hombro', 'Hombro') . $opt('les', 'lumbar', 'Zona lumbar') ?></select></div>
        <?php if (!consentimiento_salud($uid)): ?><label class="small mut" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="consiente_salud" value="1" style="margin-top:4px"><span>Solo si indicas una molestia: <?= e(SALUD_TEXTO) ?></span></label><?php endif; ?>
        <button class="btn gold" type="submit" name="modo" value="reglas">Generar rutina</button>
        <?php if ($iaOk): ?><button class="btn" type="submit" name="modo" value="ia">Pedir al coach IA (tarda hasta 1 min)</button><?php endif; ?>
        <p class="quota"><?= is_pro($u) || $lim === 0 ? 'Rutinas sin límite.' : 'Este mes: ' . $usadas . ' de ' . $lim . ' rutinas.' ?></p>
      </form>
      <div class="gen-out">
        <?= aviso_verificacion($u) ?>
        <?php if ($error): ?><div class="alert" role="alert"><?= e($error) ?> <a href="cuenta.php">Ver planes</a></div><?php endif; ?>
        <?php if ($aviso): ?><div class="alert" role="status"><?= e($aviso) ?></div><?php endif; ?>
        <?php if ($rutina): ?>
          <div class="alert ok" role="status">Rutina guardada en tu historial.</div>
          <?php render_rutina($rutina); ?>
        <?php else: ?>
          <div class="panel gen-meta">
            <div class="eyebrow">Tus rutinas</div>
            <?php if (!$historial): ?>
              <p class="mut">Aún no generas ninguna. Elige tus opciones y pulsa “Generar rutina”.</p>
            <?php else: ?>
              <div class="history">
                <?php foreach ($historial as $h): $d = json_decode($h['datos'], true); ?>
                  <a href="rutina.php?id=<?= (int)$h['id'] ?>"><span><?= e($d['nombre'] ?? 'Rutina') ?></span><span class="mut"><?= $h['origen'] === 'ia' ? 'Coach IA · ' : '' ?><?= e(date('d/m/Y', strtotime($h['creado']))) ?></span></a>
                <?php endforeach; ?>
              </div>
            <?php endif; ?>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>
</section>
</main>
<?php page_end();
