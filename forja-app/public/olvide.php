<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/correo.php';
if (current_user()) redirect('app.php');

$enviado = false;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $email = strtolower(trim(post_str('email')));
    $permitido = limite_sumar('reset-ip', ip_cliente(), 3600) <= 10;
    $permitido = limite_sumar('reset-correo', $email, 3600) <= 3 && $permitido;
    $base = rtrim((string)cfg('app_url', ''), '/');
    if (!preg_match('#^https?://#', $base)) log_evento('error', ['msg' => 'Falta app_url en config.php: no se envían enlaces de recuperación']);
    elseif ($permitido && filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $st = db()->prepare('SELECT id, nombre FROM usuarios WHERE email = ?');
        $st->execute([$email]);
        if ($u = $st->fetch()) {
            $token = bin2hex(random_bytes(32));
            db()->prepare('DELETE FROM reset_tokens WHERE expira <= ?')->execute([now()]);
            db()->prepare('UPDATE reset_tokens SET usado = 1 WHERE usuario_id = ?')->execute([$u['id']]);   // solo vale el último enlace
            db()->prepare('INSERT INTO reset_tokens (usuario_id, token_hash, expira) VALUES (?, ?, ?)')
                ->execute([$u['id'], hash('sha256', $token), date('Y-m-d H:i:s', time() + 3600)]);
            $link = $base . '/restablecer.php?t=' . $token;
            $cuerpo = "Hola {$u['nombre']},\n\nPara crear una contraseña nueva abre este enlace (vale 1 hora):\n$link\n\nSi no lo pediste, ignora este correo.";
            $quien = (int)$u['id'];
            al_terminar(function () use ($email, $cuerpo, $quien): void {   // enviar tarda: hacerlo antes delataría que la cuenta existe
                $ok = enviar_correo($email, 'Recupera tu contraseña', $cuerpo);
                log_evento($ok ? 'reset_enviado' : 'reset_no_enviado', ['usuario' => $quien]);
                if (!$ok) alerta('correo_fallido', 'No se pudo enviar un correo de recuperación');
            });
        }
    }
    $enviado = true; // misma respuesta exista o no la cuenta
}
page_start('Recuperar contraseña');
auth_open('Recuperar acceso', 'Olvidé mi contraseña', 'Te enviamos un enlace para crear una nueva.');
?>
  <?php if ($enviado): ?>
    <div class="alert ok" role="status">Si ese correo tiene cuenta, te enviamos un enlace. Revisa también la carpeta de spam. El enlace vale 1 hora.</div>
    <p class="small mut"><a href="entrar.php">Volver a entrar</a></p>
  <?php else: ?>
  <form method="post" novalidate>
    <?= csrf_field() ?>
    <div class="field"><label for="email">Correo</label><input class="input" id="email" name="email" type="email" autocomplete="email" required></div>
    <button class="btn gold" type="submit">Enviar enlace</button>
    <p class="small mut"><a href="entrar.php">Volver a entrar</a></p>
  </form>
  <?php endif; ?>
<?php auth_close(); page_end();
