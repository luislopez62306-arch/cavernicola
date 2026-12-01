<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = require_login();
$pro = is_pro($u);
$lim = (int)cfg('free_monthly_routines', 3);
$msg = ''; $err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $st = db()->prepare('SELECT password_hash FROM usuarios WHERE id = ?'); $st->execute([$u['id']]);
    $h = (string)$st->fetchColumn();
    $new = (string)($_POST['nueva'] ?? '');
    if (!password_verify((string)($_POST['actual'] ?? ''), $h)) $err = 'La contraseña actual no es correcta.';
    elseif (strlen($new) < 8) $err = 'La nueva contraseña debe tener al menos 8 caracteres.';
    elseif (!hash_equals($new, (string)($_POST['nueva2'] ?? ''))) $err = 'Las contraseñas nuevas no coinciden.';
    else {
        db()->prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        session_regenerate_id(true);
        $msg = 'Contraseña actualizada.';
    }
}
page_start('Cuenta', $u);
?>
<main>
<section class="first" style="padding-block:56px">
  <div class="wrap" style="display:flex;flex-direction:column;gap:20px">
    <div><div class="eyebrow">Cuenta</div><h2 style="margin-top:10px"><?= e($u['nombre']) ?></h2><p class="mut"><?= e($u['email']) ?></p></div>
    <form class="panel" method="post" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Seguridad</div><h3>Cambiar contraseña</h3>
      <?php if ($msg): ?><div class="alert ok" role="status"><?= e($msg) ?></div><?php endif; ?>
      <?php if ($err): ?><div class="alert" role="alert"><?= e($err) ?></div><?php endif; ?>
      <?= csrf_field() ?>
      <div class="field"><label for="actual">Contraseña actual</label><input class="input" id="actual" name="actual" type="password" autocomplete="current-password" required></div>
      <div class="field"><label for="nueva">Nueva contraseña</label><input class="input" id="nueva" name="nueva" type="password" autocomplete="new-password" minlength="8" required></div>
      <div class="field"><label for="nueva2">Repite la nueva</label><input class="input" id="nueva2" name="nueva2" type="password" autocomplete="new-password" required></div>
      <button class="btn gold" type="submit">Guardar contraseña</button>
    </form>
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
