<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/planes.php';
require __DIR__ . '/../src/stripe.php';
$u = current_user();
$pro = $u && is_pro($u);
page_start('Planes', $u);
?>
<main id="main"><div class="wrap admin planes">
  <h2>Planes</h2>
  <p class="mut">Gratis: $0. Pro: <b><?= e(precio_pro_texto()) ?></b>. Se puede cancelar cuando quieras y sigue activo hasta el final de lo pagado.</p>
  <div class="tabla" role="region" aria-label="Comparación de planes" tabindex="0"><table>
    <thead><tr><th scope="col">Qué incluye</th><th scope="col">Gratis<?= $u && !$pro ? ' · tu plan' : '' ?></th><th scope="col">Pro<?= $pro ? ' · tu plan' : '' ?></th></tr></thead>
    <tbody><?php foreach (planes_comparacion() as [$que, $g, $p]): ?><tr><th scope="row"><?= e($que) ?></th><td><?= e($g) ?></td><td><?= e($p) ?></td></tr><?php endforeach; ?></tbody>
  </table></div>
  <?php if (!$u): ?><a class="btn gold" href="registro.php">Crear cuenta</a>
  <?php elseif ($pro): ?><a class="btn" href="cuenta.php#suscripcion">Ver tu suscripción</a>
  <?php elseif (stripe_ready()): ?><form method="post" action="pagar.php"><?= csrf_field() ?><button class="btn gold" type="submit">Hazte Pro</button></form>
  <?php else: ?><p class="mut small">El pago en línea llega pronto.</p><?php endif; ?>
</div></main>
<?php page_end();
