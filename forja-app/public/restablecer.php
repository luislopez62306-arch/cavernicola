<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';

$token = $_GET['t'] ?? $_POST['t'] ?? '';
$token = is_string($token) ? $token : '';
$fila = null;
if (preg_match('/^[a-f0-9]{64}$/', $token)) {
    $st = db()->prepare('SELECT id, usuario_id FROM reset_tokens WHERE token_hash = ? AND usado = 0 AND expira > ?');
    $st->execute([hash('sha256', $token), date('Y-m-d H:i:s')]);
    $fila = $st->fetch() ?: null;
}
$error = ''; $hecho = false;
if ($fila && $_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $p = post_str('password');
    if (error_password($p) !== '') $error = error_password($p);
    elseif (!hash_equals($p, post_str('password2'))) $error = 'Las contraseñas no coinciden.';
    else {
        $hecho = db_tx(function (PDO $pdo) use ($fila, $p): bool {
            $u = $pdo->prepare('UPDATE reset_tokens SET usado = 1 WHERE id = ? AND usado = 0');
            $u->execute([$fila['id']]);
            if ($u->rowCount() !== 1) return false;   // otra petición usó el enlace primero
            $pdo->prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')->execute([password_hash($p, PASSWORD_DEFAULT), $fila['usuario_id']]);
            $pdo->prepare('UPDATE reset_tokens SET usado = 1 WHERE usuario_id = ?')->execute([$fila['usuario_id']]);
            marcar_verificado($pdo, (int)$fila['usuario_id']);   // abrir el enlace prueba que el correo es suyo
            return true;
        });
        if ($hecho) {
            log_evento('password_restablecida', ['usuario' => (int)$fila['usuario_id']]);
            dispositivo_marcar((int)$fila['usuario_id']);   // desde aquí podrá entrar aunque alguien esté fallando su contraseña
        } else $fila = null;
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
