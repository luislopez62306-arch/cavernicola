<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
if (current_user()) redirect('app.php');

$error = '';
$nombre = $email = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $nombre = trim((string)($_POST['nombre'] ?? ''));
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $pass = (string)($_POST['password'] ?? '');
    if ($nombre === '' || mb_strlen($nombre) > 80) $error = 'Escribe tu nombre (máximo 80 caracteres).';
    elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) $error = 'Escribe un correo válido.';
    elseif (strlen($pass) < 8) $error = 'La contraseña debe tener al menos 8 caracteres.';
    else {
        $st = db()->prepare('SELECT id FROM usuarios WHERE email = ?');
        $st->execute([$email]);
        if ($st->fetch()) $error = 'Ya existe una cuenta con ese correo. Entra con tu contraseña.';
        else {
            db()->prepare('INSERT INTO usuarios (email, nombre, password_hash, plan, creado) VALUES (?, ?, ?, ?, ?)')
                ->execute([$email, $nombre, password_hash($pass, PASSWORD_DEFAULT), 'free', now()]);
            login_user((int)db()->lastInsertId());
            redirect('app.php');
        }
    }
}
page_start('Crear cuenta');
?>
<main class="wrap auth">
  <form class="panel" method="post" novalidate>
    <div class="eyebrow">Gratis</div>
    <h1>Crea tu cuenta</h1>
    <?php if ($error): ?><div class="alert" role="alert"><?= e($error) ?></div><?php endif; ?>
    <?= csrf_field() ?>
    <div class="field"><label for="nombre">Nombre</label><input class="input" id="nombre" name="nombre" autocomplete="name" required value="<?= e($nombre) ?>"></div>
    <div class="field"><label for="email">Correo</label><input class="input" id="email" name="email" type="email" autocomplete="email" required value="<?= e($email) ?>"></div>
    <div class="field"><label for="password">Contraseña (mínimo 8 caracteres)</label><input class="input" id="password" name="password" type="password" autocomplete="new-password" minlength="8" required></div>
    <button class="btn gold" type="submit">Crear cuenta</button>
    <p class="small mut">¿Ya tienes cuenta? <a href="entrar.php">Entra aquí</a>.</p>
  </form>
</main>
<?php page_end();
