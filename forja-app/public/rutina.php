<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = require_login();
$st = db()->prepare('SELECT datos, origen, creado FROM rutinas WHERE id = ? AND usuario_id = ?');
$st->execute([(int)($_GET['id'] ?? 0), (int)$u['id']]);
$row = $st->fetch();
if (!$row) { http_response_code(404); }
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
      <?php render_rutina(json_decode($row['datos'], true) ?: []); ?>
    <?php endif; ?>
  </div>
</section>
</main>
<?php page_end();
