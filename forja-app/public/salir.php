<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = current_user();
if (!$u) redirect('index.php');
// Solo se cierra con el token de la sesión: un enlace o imagen de otra web no puede hacerlo.
$t = $_POST['csrf'] ?? $_GET['c'] ?? '';
if (is_string($t) && $t !== '' && hash_equals(csrf_token(), $t)) { cerrar_sesion(); pagina_salida((int)$u['id']); exit; }
page_start('Salir', $u);
auth_open('Sesión', 'Cerrar sesión', '¿Quieres salir de tu cuenta en este dispositivo?');
?>
  <form method="post"><?= csrf_field() ?><button class="btn gold" type="submit">Salir</button></form>
  <p class="small mut"><a href="app.php">Volver a mi plan</a></p>
<?php auth_close(); page_end();
