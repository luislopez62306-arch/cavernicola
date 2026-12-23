<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = require_login();
$st = db()->prepare('SELECT datos, parametros, origen, creado FROM rutinas WHERE id = ? AND usuario_id = ?');
$st->execute([(int)($_GET['id'] ?? 0), (int)$u['id']]);
$row = $st->fetch();
if (!$row) { http_response_code(404); }
// Sin autorización no se muestra la molestia que se indicó al generarla (queda guardada)
$datos = $row ? (json_decode($row['datos'], true) ?: []) : [];
$oculta = $row && (json_decode($row['parametros'], true)['les'] ?? 'ninguna') !== 'ninguna' && !consentimiento_salud((int)$u['id']);
if ($oculta) $datos = rutina_sin_salud($datos, $row['origen']);
if ($row && (json_decode($row['parametros'], true)['recup'] ?? 'sin') !== 'sin' && !consentimiento_recup((int)$u['id'])) $datos = rutina_sin_recup($datos);
page_start('Rutina', $u);
?>
<main>
<section class="first" style="padding-block:56px">
  <div class="wrap gen-out">
    <p><a href="generador.php">← Volver al generador</a></p>
    <?php if (!$row): ?>
      <div class="alert">No encontramos esa rutina.</div>
    <?php else: ?>
      <p class="mut small"><?= $row['origen'] === 'ia' ? 'Generada por el coach IA' : 'Generada con las reglas del método' ?> · <?= e(date('d/m/Y H:i', strtotime($row['creado']))) ?></p>
      <?php if ($oculta): ?><div class="alert" role="status">Las notas sobre tu molestia están ocultas. Para verlas, autoriza los datos de salud en <a href="cuenta.php#salud">Cuenta</a>.</div><?php endif; ?>
      <?php render_rutina($datos); ?>
    <?php endif; ?>
  </div>
</section>
</main>
<?php page_end();
