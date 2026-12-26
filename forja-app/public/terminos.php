<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
page_start('Términos de uso', current_user());
?>
<main class="wrap" style="padding-block:56px;max-width:760px;display:flex;flex-direction:column;gap:16px">
  <div class="eyebrow">Legal</div><h1 style="font-size:56px">Términos de uso</h1>
  <p class="mut">Última actualización: 22/12/2026. Texto base: revísalo con un abogado antes de cobrar.</p>
  <h3>1. Qué es el servicio</h3><p>RIR Hipertrofia ofrece planes de entrenamiento, registro de series y un generador de rutinas. Es información general de ejercicio, no asesoría médica.</p>
  <h3>2. Salud</h3><p>Consulta a un profesional antes de empezar si tienes lesiones o condiciones médicas. Detén el ejercicio ante dolor agudo. Entrenas bajo tu propia responsabilidad.</p>
  <h3>3. Tu cuenta</h3><p>Eres responsable de tu contraseña y de lo que ocurra con tu cuenta. Puedes pedir que la eliminemos en cualquier momento.</p>
  <h3>4. Uso aceptable</h3><p>No uses el servicio para abusar, automatizar accesos masivos ni copiar su contenido para revenderlo.</p>
  <h3>5. Planes y pagos</h3><p>El plan gratis tiene un límite mensual de rutinas generadas. Las condiciones del plan Pro se publicarán antes de su lanzamiento. El acceso Pro puede suspenderse si un pago se reembolsa por completo o se disputa.</p>
  <h3>6. Cambios</h3><p>Podemos actualizar estos términos; el uso continuado implica aceptarlos.</p>
</main>
<?php page_end();
