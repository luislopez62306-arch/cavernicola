<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
if (current_user()) redirect('app.php');

$error = '';
$email = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $email = strtolower(trim(post_str('email')));
    $pass = post_str('password');
    $ip = ip_cliente();
    $st = db()->prepare('SELECT id, password_hash FROM usuarios WHERE email = ?');
    $st->execute([$email]);
    $row = $st->fetch();
    $st->closeCursor();
    // El contador vive en la base: borrar las cookies no lo reinicia. Se suma antes de comprobar (atómico).
    // Un dispositivo que ya entró en esta cuenta tiene su propio cupo y no le afectan los ataques de otros.
    $disp = $row ? dispositivo_conocido($email, $row['password_hash']) : null;
    if ($disp) $bloqueado = limite_sumar('login-disp', $disp, 900) > 10;
    else {
        $bloqueado = limite_sumar('login', "$email|$ip", 900) > 5;
        $bloqueado = limite_sumar('login-ip', $ip, 900) > 50 || $bloqueado;
        $bloqueado = limite_sumar('login-correo', $email, 900) > 20 || $bloqueado;
    }
    if ($bloqueado) {
        log_evento('login_bloqueado', ['correo' => anon($email), 'ip' => anon($ip)]);
        http_response_code(429);
        $error = 'Demasiados intentos. Espera 15 minutos o usa “¿Olvidaste tu contraseña?”.';
    } else {
        // Si el correo no existe se compara igual, para no delatarlo por el tiempo de respuesta
        $hash = $row ? $row['password_hash'] : '$2y$10$usesomesillystringforsalttqY8j0gq0O9gO1mYt6Qk7k1mQpXqz6';
        if (password_verify($pass, $hash) && $row) {
            if (password_needs_rehash($row['password_hash'], PASSWORD_DEFAULT)) {
                db()->prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')->execute([password_hash($pass, PASSWORD_DEFAULT), $row['id']]);
            }
            limite_borrar('login', "$email|$ip");
            limite_borrar('login-correo', $email);
            if ($disp) limite_borrar('login-disp', $disp);
            $tras = (string)($_SESSION['tras_login'] ?? '');   // se lee antes: entrar vacía la sesión
            login_user((int)$row['id']);
            redirect(preg_match('#^verificar\.php\?t=[a-f0-9]{64}$#', $tras) ? $tras : 'app.php');
        }
        log_evento('login_fallido', ['correo' => anon($email), 'ip' => anon($ip)]);
        $error = 'Correo o contraseña incorrectos.';
    }
}
page_start('Entrar');
?>
<?php auth_open('Bienvenido de vuelta', 'Entra a tu cuenta', 'Tu plan y tu registro te esperan.'); ?>
  <form method="post" novalidate>
    <?php if ($error): ?><div class="alert" role="alert"><?= e($error) ?></div><?php endif; ?>
    <?= csrf_field() ?>
    <div class="field"><label for="email">Correo</label><input class="input" id="email" name="email" type="email" autocomplete="email" required value="<?= e($email) ?>"></div>
    <div class="field"><label for="password">Contraseña</label><div class="pw"><input class="input" id="password" name="password" type="password" autocomplete="current-password" required><button type="button" data-eye="password" aria-pressed="false">Ver</button></div></div>
    <button class="btn gold" type="submit">Entrar</button>
    <p class="small mut"><a href="olvide.php">¿Olvidaste tu contraseña?</a></p>
    <p class="small mut">¿No tienes cuenta? <a href="registro.php">Créala gratis</a>.</p>
  </form>
<?php auth_close(); page_end();
