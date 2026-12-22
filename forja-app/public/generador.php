<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/generador.php';
$u = require_login();
$uid = (int)$u['id'];

$params = gen_params($_POST ?: []);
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

$opt = fn(string $name, string $val, string $label) => '<option value="' . e($val) . '"' . ($params[$name] === $val ? ' selected' : '') . '>' . e($label) . '</option>';
page_start('Generador', $u);
?>
<main>
<section class="first" style="padding-block:56px">
  <div class="wrap">
    <?php coach_pestanas('rutina'); ?>
    <div class="sec-head">
      <div><div class="eyebrow">Generador</div><h2>Crea una rutina nueva</h2></div>
      <p class="mut">Cada ejercicio sale con músculo, series, RIR, tempo, descanso, técnica y alternativa.</p>
    </div>
    <div class="gen">
      <form class="panel" method="post">
        <?= csrf_field() ?><input type="hidden" name="clave_ia" value="<?= e(bin2hex(random_bytes(16))) ?>">
        <div class="field"><label for="dias">Días por semana</label>
          <select id="dias" name="dias"><?php foreach ([3, 4, 5, 6] as $d): ?><option value="<?= $d ?>"<?= $params['dias'] === $d ? ' selected' : '' ?>><?= $d ?> días</option><?php endforeach; ?></select></div>
        <div class="field"><label for="nivel">Nivel</label>
          <select id="nivel" name="nivel"><?= $opt('nivel', 'principiante', 'Principiante') . $opt('nivel', 'intermedio', 'Intermedio') . $opt('nivel', 'avanzado', 'Avanzado') ?></select></div>
        <div class="field"><label for="prio">Músculo prioritario</label>
          <select id="prio" name="prio"><?php foreach (PRIO_LABEL as $k => $l) echo $opt('prio', $k, ucfirst($l)); ?></select></div>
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
