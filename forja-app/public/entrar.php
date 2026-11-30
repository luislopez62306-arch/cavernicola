<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
if (current_user()) redirect('app.php');

$error = '';
$email = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $pass = (string)($_POST['password'] ?? '');
    $_SESSION['intentos'] = ($_SESSION['intentos'] ?? 0) + 1;
    if ($_SESSION['intentos'] > 5) sleep(min(10, $_SESSION['intentos'] - 5));
    $st = db()->prepare('SELECT id, password_hash FROM usuarios WHERE email = ?');
    $st->execute([$email]);
    $row = $st->fetch();
    if ($row && password_verify($pass, $row['password_hash'])) {
        if (password_needs_rehash($row['password_hash'], PASSWORD_DEFAULT)) {
            db()->prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')->execute([password_hash($pass, PASSWORD_DEFAULT), $row['id']]);
        }
        unset($_SESSION['intentos']);
        login_user((int)$row['id']);
        redirect('app.php');
    }
    $error = 'Correo o contraseña incorrectos.';
}
page_start('Entrar');
?>
<main class="wrap auth">
  <form class="panel" method="post" novalidate>
    <div class="eyebrow">Bienvenido de vuelta</div>
    <h1>Entra a tu cuenta</h1>
    <?php if ($error): ?><div class="alert" role="alert"><?= e($error) ?></div><?php endif; ?>
    <?= csrf_field() ?>
    <div class="field"><label for="email">Correo</label><input class="input" id="email" name="email" type="email" autocomplete="email" required value="<?= e($email) ?>"></div>
    <div class="field"><label for="password">Contraseña</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required></div>
    <button class="btn gold" type="submit">Entrar</button>
    <p class="small mut">¿No tienes cuenta? <a href="registro.php">Créala gratis</a>.</p>
  </form>
</main>
<?php page_end();
