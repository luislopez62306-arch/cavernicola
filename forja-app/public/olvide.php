<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
if (current_user()) redirect('app.php');

$enviado = false;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $_SESSION['reset_n'] = ($_SESSION['reset_n'] ?? 0) + 1;
    if ($_SESSION['reset_n'] <= 5 && filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $st = db()->prepare('SELECT id, nombre FROM usuarios WHERE email = ?');
        $st->execute([$email]);
        if ($u = $st->fetch()) {
            $token = bin2hex(random_bytes(32));
            db()->prepare('INSERT INTO reset_tokens (usuario_id, token_hash, expira) VALUES (?, ?, ?)')
                ->execute([$u['id'], hash('sha256', $token), date('Y-m-d H:i:s', time() + 3600)]);
            $base = rtrim((string)cfg('app_url', ''), '/');
            $link = $base . '/restablecer.php?t=' . $token;
            $from = (string)cfg('mail_from', 'no-responder@localhost');
            $cuerpo = "Hola {$u['nombre']},\n\nPara crear una contraseña nueva abre este enlace (vale 1 hora):\n$link\n\nSi no lo pediste, ignora este correo.";
            @mail($email, '=?UTF-8?B?' . base64_encode('Recupera tu contraseña') . '?=', $cuerpo,
                "From: $from\r\nContent-Type: text/plain; charset=UTF-8");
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
