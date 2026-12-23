<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
page_start('Privacidad', current_user());
?>
<main class="wrap" style="padding-block:56px;max-width:760px;display:flex;flex-direction:column;gap:16px">
  <div class="eyebrow">Legal</div><h1 style="font-size:56px">Política de privacidad</h1>
  <p class="mut">Última actualización: 22/12/2026. Texto base: revísalo con un abogado antes de lanzar.</p>
  <h3>Qué guardamos</h3><p>Tu nombre y correo; la contraseña como huella irreversible; tus rutinas generadas; el registro de kilos y repeticiones; las notas que escribas; si usas el chat del coach, la conversación (las últimas 200 entradas), las notas y preferencias que le pidas recordar, sus propuestas y cuántas consultas de IA haces; y, si las anotas, tus medidas corporales (peso, cintura, pecho, brazo y muslo). Guardamos también si confirmaste tu correo y el historial de las autorizaciones que das o retiras.</p>
  <p>También guardamos qué días usas la app (solo la fecha, durante unos 13 meses) y los cobros que confirma Stripe (importe y fecha).</p>
  <h3>Qué ve quien administra</h3><p>El panel de administración muestra tu correo, nombre, plan, estado de pago, último día de uso y cuántas consultas de IA llevas. No muestra tus entrenamientos, notas, conversaciones, medidas ni molestias.</p>
  <h3>Datos de salud</h3><p>Las medidas y las molestias o lesiones son datos sensibles. Solo se guardan y se usan si lo autorizas, desde Cuenta o al generar una rutina. Puedes retirar la autorización cuando quieras (lo ya guardado deja de mostrarse y de usarse) y borrar esos datos del registro, de sus copias anteriores y de tus rutinas. En las copias de seguridad del servidor desaparecen al cumplirse sus 14 días.</p>
  <h3>Para qué</h3><p>Solo para darte el servicio: iniciar sesión, mostrar tu plan y tu progreso, cobrar el plan Pro si lo contratas y enviarte los correos de confirmación y de recuperación de contraseña. No vendemos tus datos ni usamos publicidad.</p>
  <h3>Quién más los recibe</h3>
  <p><b>Stripe</b> (pagos): tu correo y un número interno de usuario si contratas Pro; los datos de tu tarjeta los recoge Stripe y nunca pasan por nuestro servidor.<br>
  <b>Resend</b> (correo, si está activado): tu dirección y el mensaje de confirmación o recuperación.<br>
  <b>Anthropic</b> (IA, si la usas): al generar una rutina, los datos del formulario (días, nivel, objetivo, lesión). En el chat del coach, y solo si lo autorizas: tu mensaje, los anteriores recientes, tus notas, tu rutina y tu registro de entrenamiento; las molestias y el cansancio solo si además autorizaste esos datos. No se envían tu nombre, correo, contraseña ni medidas corporales. Lo que escribas tú en un mensaje o una nota viaja tal cual: no incluyas datos que no quieras compartir. Puedes retirar la autorización y borrar la conversación desde el chat.<br>
  <b>Google Fonts</b>: tu navegador descarga las tipografías y Google recibe tu dirección IP.<br>
  <b>Hostinger</b>: aloja el servidor y la base de datos.</p>
  <h3>En tu dispositivo</h3><p>Una cookie de sesión necesaria para mantenerte conectado y otra que reconoce un dispositivo desde el que ya entraste (dura 180 días y no inicia sesión), para que nadie pueda dejarte fuera fallando tu contraseña. El navegador guarda además el tema, el día que estabas viendo y, si no hay conexión, lo que anotaste hasta que se pueda enviar. Al cerrar sesión se borra lo de tu cuenta, salvo el tema; si queda algo sin enviar, se te pregunta antes. Lo que otra cuenta dejó sin enviar en el mismo equipo se conserva hasta que su titular entre.</p>
  <h3>Cuánto tiempo</h3><p>Tus datos se conservan mientras exista tu cuenta. La respuesta de la IA a cada consulta se guarda aparte como máximo 24 horas, para no cobrar dos veces un mismo envío. Al reiniciar un bloque o cambiar de rutina guardamos hasta 15 copias del registro anterior para poder recuperarlo. Las copias de seguridad del servidor se cifran y se borran a los 14 días y los registros técnicos (sin tu correo ni tu IP en claro) a los 90.</p>
  <h3>Tus derechos</h3><p>Puedes descargar todos tus datos en formato JSON y borrar tu cuenta desde la página Cuenta. El borrado cancela tu suscripción y elimina tu perfil, progreso y rutinas; en las copias de seguridad desaparecen al cumplirse sus 14 días, y Stripe conserva los datos de facturación que le exige la ley. También puedes pedir acceso, corrección o eliminación al correo de contacto del sitio.</p>
</main>
<?php page_end();
