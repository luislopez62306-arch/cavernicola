<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = require_login();
$pro = is_pro($u);
$lim = (int)cfg('free_monthly_routines', 3);
page_start('Cuenta', $u);
?>
<main>
<section class="first" style="padding-block:56px">
  <div class="wrap" style="display:flex;flex-direction:column;gap:20px">
    <div><div class="eyebrow">Cuenta</div><h2 style="margin-top:10px"><?= e($u['nombre']) ?></h2><p class="mut"><?= e($u['email']) ?></p></div>
    <div class="pricing">
      <div class="panel price<?= $pro ? '' : ' pro' ?>">
        <h3>Gratis <?= $pro ? '' : '· tu plan' ?></h3>
        <ul><li>Plan de 6 semanas con registro</li><li>Progreso guardado</li><li><?= $lim ?: 'Sin límite de' ?> rutinas generadas al mes</li></ul>
      </div>
      <div class="panel price<?= $pro ? ' pro' : '' ?>">
        <h3>Pro <?= $pro ? '· tu plan' : '' ?></h3>
        <ul><li>Rutinas sin límite</li><li>Coach IA</li></ul>
        <?php if ($pro): ?>
          <p class="mut small"><?= $u['pro_hasta'] ? 'Activo hasta el ' . e(date('d/m/Y', strtotime($u['pro_hasta']))) : 'Activo' ?></p>
        <?php else: ?>
          <p class="mut small">El pago en línea llega pronto.</p>
        <?php endif; ?>
      </div>
    </div>
  </div>
</section>
</main>
<?php page_end();
