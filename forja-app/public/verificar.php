<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$token = $_GET['t'] ?? '';
$token = is_string($token) && preg_match('/^[a-f0-9]{64}$/', $token) ? $token : '';
$u = current_user();

$titulo = 'Confirma tu correo'; $msg = ''; $ok = false; $reenviar = false;
if (!$u) {
    if ($token === '') redirect('entrar.php');
    $_SESSION['tras_login'] = 'verificar.php?t=' . $token;   // tras entrar se vuelve aquí
    $msg = 'Entra a tu cuenta para confirmar el correo.';
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    if (correo_confirmado($u)) { $msg = 'Tu correo ya está confirmado.'; $ok = true; }
    else {
        $r = enviar_verificacion((int)$u['id'], $u['email'], $u['nombre']);
        $ok = $r === 'enviado';
        $msg = ['enviado' => 'Te enviamos un enlace nuevo. Revisa también la carpeta de spam.', 'limite' => 'Ya pediste varios enlaces. Inténtalo dentro de una hora.', 'error' => 'No pudimos enviar el correo. Inténtalo más tarde.'][$r];
        $reenviar = true;
    }
} elseif ($token !== '' && verificar_token($token, (int)$u['id'])) {
    $msg = 'Correo confirmado.'; $ok = true;
} elseif (correo_confirmado($u)) {
    $msg = 'Tu correo ya está confirmado.'; $ok = true;
} else {
    $msg = $token !== '' ? 'Este enlace no es válido para tu cuenta o ya venció.' : 'Aún no has confirmado ' . $u['email'] . '.';
    $reenviar = true;
}
page_start($titulo, $u);
auth_open('Cuenta', $titulo, 'Así protegemos tu acceso y tus pagos.');
?>
  <div class="alert<?= $ok ? ' ok' : '' ?>" role="status"><?= e($msg) ?></div>
  <?php if (!$u): ?><a class="btn gold" href="entrar.php">Entrar</a>
  <?php elseif ($reenviar): ?>
    <form method="post" action="verificar.php"><?= csrf_field() ?><input type="hidden" name="accion" value="reenviar"><button class="btn gold" type="submit">Enviar enlace nuevo</button></form>
    <p class="small mut"><a href="app.php">Ir a mi plan</a></p>
  <?php else: ?><a class="btn gold" href="app.php">Ir a mi plan</a><?php endif; ?>
<?php auth_close(); page_end();
