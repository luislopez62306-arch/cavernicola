<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
if (current_user()) redirect('app.php');

$error = '';
$nombre = $email = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $nombre = trim(post_str('nombre'));
    $email = strtolower(trim(post_str('email')));
    $pass = post_str('password');
    if ($nombre === '' || mb_strlen($nombre) > 80) $error = 'Escribe tu nombre (máximo 80 caracteres).';
    elseif (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) $error = 'Escribe un correo válido.';
    elseif (!hash_equals($pass, post_str('password2'))) $error = 'Las contraseñas no coinciden.';
    elseif (error_password($pass) !== '') $error = error_password($pass);
    elseif (limite_sumar('registro', ip_cliente(), 3600) > 10) { http_response_code(429); $error = 'Demasiados registros desde esta conexión. Inténtalo más tarde.'; }
    else {
        $st = db()->prepare('SELECT id FROM usuarios WHERE email = ?');
        $st->execute([$email]);
        if ($st->fetch()) $error = 'Ya existe una cuenta con ese correo. Entra con tu contraseña.';
        else {
            try {
                db()->prepare('INSERT INTO usuarios (email, nombre, password_hash, plan, email_estado, creado) VALUES (?, ?, ?, ?, ?, ?)')
                    ->execute([$email, $nombre, password_hash($pass, PASSWORD_DEFAULT), 'free', verificacion_activa() ? 'pendiente' : 'previo', now()]);
            } catch (PDOException $e) {
                if ($e->getCode() !== '23000') throw $e;   // otro registro con el mismo correo llegó antes
                redirect('entrar.php');
            }
            $id = (int)db()->lastInsertId();
            log_evento('registro', ['usuario' => $id]);
            login_user($id);
            if (verificacion_activa()) enviar_verificacion($id, $email, $nombre);
            redirect('app.php');
        }
    }
}
page_start('Crear cuenta');
?>
<?php auth_open('Gratis · sin tarjeta', 'Crea tu cuenta', 'Con tu correo y una contraseña guardas tu progreso en cualquier dispositivo.'); ?>
  <form method="post" novalidate>
    <?php if ($error): ?><div class="alert" role="alert"><?= e($error) ?></div><?php endif; ?>
    <?= csrf_field() ?>
    <div class="field"><label for="nombre">Nombre</label><input class="input" id="nombre" name="nombre" autocomplete="name" required value="<?= e($nombre) ?>"></div>
    <div class="field"><label for="email">Correo</label><input class="input" id="email" name="email" type="email" autocomplete="email" required value="<?= e($email) ?>"></div>
    <div class="field"><label for="password">Contraseña (mínimo 8 caracteres)</label><div class="pw"><input class="input" id="password" name="password" type="password" autocomplete="new-password" minlength="8" required><button type="button" data-eye="password" aria-pressed="false">Ver</button></div>
      <div class="meter" id="meter" data-s="0"><i></i><i></i><i></i><i></i></div><small class="mut"></small></div>
    <div class="field"><label for="password2">Repite la contraseña</label><input class="input" id="password2" name="password2" type="password" autocomplete="new-password" required></div>
    <p class="small mut">Al crear tu cuenta aceptas los <a href="terminos.php">Términos</a> y la <a href="privacidad.php">Política de privacidad</a>.</p>
    <button class="btn gold" type="submit">Crear cuenta</button>
    <p class="small mut">¿Ya tienes cuenta? <a href="entrar.php">Entra aquí</a>.</p>
  </form>
<?php auth_close(); page_end();
