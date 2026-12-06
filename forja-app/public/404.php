<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
http_response_code(404);
$u = current_user();
page_start('Página no encontrada', $u);
?>
<main id="main">
<section class="first" style="padding-block:96px">
  <div class="wrap" style="max-width:640px">
    <h1>Esta página no existe.<span>Vuelve a tu plan.</span></h1>
    <p class="lead" style="margin-top:20px">El enlace está roto o la página cambió de sitio.</p>
    <div class="cta" style="margin-top:28px"><a class="btn gold" href="<?= $u ? 'app.php' : 'index.php' ?>"><?= $u ? 'Ir a mi plan' : 'Ir al inicio' ?></a></div>
  </div>
</section>
</main>
<?php page_end();
