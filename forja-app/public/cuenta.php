<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/stripe.php';
$u = require_login();
$pro = is_pro($u);
$lim = (int)cfg('free_monthly_routines', 3);
$msg = ''; $err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $st = db()->prepare('SELECT password_hash FROM usuarios WHERE id = ?'); $st->execute([$u['id']]);
    $h = (string)$st->fetchColumn();
    if (limite_sumar('cuenta', (string)$u['id'], 900) > 10) {
        http_response_code(429); $err = 'Demasiados intentos. Espera 15 minutos.';
    } elseif (post_str('accion') === 'borrar') {
        if (!password_verify(post_str('pw_borrar'), $h) || strtoupper(trim(post_str('confirma'))) !== 'BORRAR') {
            $err = 'Para borrar la cuenta escribe BORRAR y tu contraseña actual correcta.';
        } elseif (($fallo = stripe_cancelar_de($u)) !== '') {
            $err = $fallo;   // no se borra: si no, se seguiría cobrando a una cuenta que ya no existe
        } else {
            db()->prepare('DELETE FROM usuarios WHERE id = ?')->execute([$u['id']]);   // progreso, rutinas y tokens caen por ON DELETE CASCADE
            log_evento('cuenta_borrada', ['usuario' => (int)$u['id']]);
            cerrar_sesion();
            redirect('index.php');
        }
    } else {
        $new = post_str('nueva');
        if (!password_verify(post_str('actual'), $h)) $err = 'La contraseña actual no es correcta.';
        elseif (error_password($new) !== '') $err = error_password($new);
        elseif (!hash_equals($new, post_str('nueva2'))) $err = 'Las contraseñas nuevas no coinciden.';
        else {
            db()->prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $u['id']]);
            db()->prepare('UPDATE reset_tokens SET usado = 1 WHERE usuario_id = ?')->execute([$u['id']]);
            login_user((int)$u['id']);   // esta sesión sigue; las demás quedan cerradas
            log_evento('password_cambiada', ['usuario' => (int)$u['id']]);
            $msg = 'Contraseña actualizada.';
        }
    }
}
page_start('Cuenta', $u);
?>
<main>
<section class="first" style="padding-block:56px">
  <div class="wrap cuenta-grid">
    <div class="head"><div class="eyebrow">Cuenta</div><h2 style="margin-top:10px"><?= e($u['nombre']) ?></h2><p class="mut"><?= e($u['email']) ?></p></div>
    <?= aviso_verificacion($u) ?>
    <?php if (($_GET['pago'] ?? '') === 'verifica'): ?><div class="alert" role="alert">Antes de pagar, confirma tu correo.</div><?php endif; ?>
    <?php if (($_GET['pago'] ?? '') === 'ok'): ?><div class="alert ok" role="status">Pago recibido. Tu plan Pro se activa en unos segundos; recarga si aún no aparece.</div><?php endif; ?>
    <?php if (($_GET['pago'] ?? '') === 'error'): ?><div class="alert" role="alert">No se pudo iniciar el pago. Inténtalo de nuevo.</div><?php endif; ?>
    <form class="panel" method="post" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Seguridad</div><h3>Cambiar contraseña</h3>
      <?php if ($msg): ?><div class="alert ok" role="status"><?= e($msg) ?></div><?php endif; ?>
      <?php if ($err): ?><div class="alert" role="alert"><?= e($err) ?></div><?php endif; ?>
      <?= csrf_field() ?>
      <div class="field"><label for="actual">Contraseña actual</label><input class="input" id="actual" name="actual" type="password" autocomplete="current-password" required></div>
      <div class="field"><label for="nueva">Nueva contraseña</label><input class="input" id="nueva" name="nueva" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></div>
      <div class="field"><label for="nueva2">Repite la nueva</label><input class="input" id="nueva2" name="nueva2" type="password" autocomplete="new-password" required></div>
      <button class="btn gold" type="submit">Guardar contraseña</button>
    </form>
    <div class="panel" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Tus datos</div><h3>Descargar o borrar</h3>
      <form method="post" action="exportar.php"><?= csrf_field() ?><button class="btn" type="submit">Descargar mis datos (JSON)</button></form>
      <form method="post" style="display:flex;flex-direction:column;gap:12px;border-top:1px solid var(--line);padding-top:14px">
        <?= csrf_field() ?><input type="hidden" name="accion" value="borrar">
        <p class="mut small">Borrar la cuenta elimina para siempre tu perfil, progreso y rutinas. No se puede deshacer.</p>
        <div class="field"><label for="confirma">Escribe BORRAR para confirmar</label><input class="input" id="confirma" name="confirma" autocomplete="off" required></div>
        <div class="field"><label for="pw_borrar">Contraseña actual</label><input class="input" id="pw_borrar" name="pw_borrar" type="password" autocomplete="current-password" required></div>
        <button class="btn" type="submit" style="border-color:var(--ember);color:var(--ember)">Borrar mi cuenta</button>
      </form>
    </div>
    <div class="pricing">
      <div class="panel price<?= $pro ? '' : ' pro' ?>">
        <h3>Gratis <?= $pro ? '' : '· tu plan' ?></h3>
        <ul><li>Plan de 6 semanas con registro</li><li>Progreso guardado</li><li><?= $lim ?: 'Sin límite de' ?> rutinas generadas al mes</li></ul>
      </div>
      <div class="panel price<?= $pro ? ' pro' : '' ?>">
        <h3>Pro <?= $pro ? '· tu plan' : '' ?></h3><p class="mut small"><?= e(cfg('pro_precio', '')) ?></p>
        <ul><li>Rutinas sin límite</li><li>Coach IA</li></ul>
        <?php if ($pro): ?>
          <?php if (!empty($u['stripe_customer']) && stripe_ready()): ?><form method="post" action="pagar.php"><?= csrf_field() ?><input type="hidden" name="accion" value="portal"><button class="btn" type="submit">Gestionar suscripción</button></form><?php endif; ?>
          <p class="mut small"><?= $u['pro_hasta'] ? 'Activo hasta el ' . e(date('d/m/Y', strtotime($u['pro_hasta']))) : 'Activo' ?></p>
        <?php else: ?>
          <?php if (stripe_ready()): ?>
            <form method="post" action="pagar.php"><?= csrf_field() ?><button class="btn gold" type="submit">Hazte Pro</button></form>
          <?php else: ?><p class="mut small">El pago en línea llega pronto.</p><?php endif; ?>
        <?php endif; ?>
      </div>
    </div>
  </div>
</section>
</main>
<?php page_end();
