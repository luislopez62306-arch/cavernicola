<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
page_start('Privacidad', current_user());
?>
<main class="wrap" style="padding-block:56px;max-width:760px;display:flex;flex-direction:column;gap:16px">
  <div class="eyebrow">Legal</div><h1 style="font-size:56px">Política de privacidad</h1>
  <p class="mut">Última actualización: <?= date('d/m/Y') ?>. Texto base: revísalo con un abogado antes de lanzar.</p>
  <h3>Qué guardamos</h3><p>Tu nombre, correo, la contraseña cifrada (no se puede leer), tus rutinas generadas y el registro de kilos y repeticiones.</p>
  <h3>Para qué</h3><p>Solo para darte el servicio: iniciar sesión, mostrar tu plan y tu progreso, y enviarte el correo de recuperación de contraseña.</p>
  <h3>Coach IA</h3><p>Si usas el coach IA, los datos que pones en el formulario (días, nivel, objetivo, lesión) se envían a Anthropic para generar la rutina. No se envía tu correo ni tu contraseña.</p>
  <h3>Cookies</h3><p>Usamos una sola cookie de sesión necesaria para mantenerte conectado. No usamos cookies de publicidad.</p>
  <h3>Tus derechos</h3><p>Puedes descargar todos tus datos en formato JSON y borrar tu cuenta cuando quieras desde la página Cuenta; el borrado elimina de forma permanente tu perfil, progreso y rutinas. También puedes pedir acceso, corrección o eliminación escribiendo al correo de contacto del sitio.</p>
</main>
<?php page_end();
