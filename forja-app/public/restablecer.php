<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';

$token = (string)($_GET['t'] ?? $_POST['t'] ?? '');
$fila = null;
if (preg_match('/^[a-f0-9]{64}$/', $token)) {
    $st = db()->prepare('SELECT id, usuario_id FROM reset_tokens WHERE token_hash = ? AND usado = 0 AND expira > ?');
    $st->execute([hash('sha256', $token), date('Y-m-d H:i:s')]);
    $fila = $st->fetch() ?: null;
}
$error = ''; $hecho = false;
if ($fila && $_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $p = (string)($_POST['password'] ?? '');
    if (strlen($p) < 8) $error = 'La contraseña debe tener al menos 8 caracteres.';
    elseif (!hash_equals($p, (string)($_POST['password2'] ?? ''))) $error = 'Las contraseñas no coinciden.';
    else {
        db()->prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')->execute([password_hash($p, PASSWORD_DEFAULT), $fila['usuario_id']]);
        db()->prepare('UPDATE reset_tokens SET usado = 1 WHERE usuario_id = ?')->execute([$fila['usuario_id']]);
        $hecho = true;
    }
}
page_start('Nueva contraseña');
auth_open('Recuperar acceso', 'Nueva contraseña', 'Elige una contraseña de al menos 8 caracteres.');
if ($hecho): ?>
  <div class="alert ok" role="status">Contraseña actualizada.</div>
  <a class="btn gold" href="entrar.php">Entrar</a>
<?php elseif (!$fila): ?>
  <div class="alert" role="alert">Este enlace no es válido o ya venció.</div>
  <a class="btn" href="olvide.php">Pedir otro enlace</a>
<?php else: ?>
  <form method="post" novalidate>
    <?php if ($error): ?><div class="alert" role="alert"><?= e($error) ?></div><?php endif; ?>
    <?= csrf_field() ?><input type="hidden" name="t" value="<?= e($token) ?>">
    <div class="field"><label for="password">Nueva contraseña</label><div class="pw"><input class="input" id="password" name="password" type="password" autocomplete="new-password" minlength="8" required><button type="button" data-eye="password" aria-pressed="false">Ver</button></div><div class="meter" id="meter" data-s="0"><i></i><i></i><i></i><i></i></div><small class="mut"></small></div>
    <div class="field"><label for="password2">Repítela</label><input class="input" id="password2" name="password2" type="password" autocomplete="new-password" required></div>
    <button class="btn gold" type="submit">Guardar contraseña</button>
  </form>
<?php endif;
auth_close(); page_end();
