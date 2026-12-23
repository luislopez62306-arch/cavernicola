<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/stripe.php';
require __DIR__ . '/../src/planes.php';
require __DIR__ . '/../src/admin.php';
require __DIR__ . '/../src/registros.php';
require __DIR__ . '/../src/fotos.php';
$u = require_login();
$pro = is_pro($u);
$lim = (int)cfg('free_monthly_routines', 3);
$msg = ''; $err = ''; $msgRecup = ''; $msgSalud = ''; $msgMod = ''; $tipoMod = '';
// tipo => [título, casilla para borrar, mensaje al borrar, autorización aparte para el coach IA]
const PANELES_MODULO = [
    'nutricion' => ['Alimentación', 'Entiendo que se borran mi diario, mis alimentos, recetas y objetivos, y no se puede deshacer.', 'Se borraron tus datos de alimentación.', 'coach_nutri'],
    'descanso' => ['Descanso', 'Entiendo que se borran mis registros de descanso y no se puede deshacer.', 'Se borraron tus registros de descanso.', 'coach_descanso'],
    'fotos' => ['Fotografías de progreso', 'Entiendo que se borran todas mis fotografías y no se puede deshacer.', 'Se borraron todas tus fotografías.'],
    'coach_nutri' => ['Compartir mi alimentación con el coach IA'], 'coach_descanso' => ['Compartir mi descanso con el coach IA'],
];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    $st = db()->prepare('SELECT password_hash FROM usuarios WHERE id = ?'); $st->execute([$u['id']]);
    $h = (string)$st->fetchColumn();
    if (in_array(post_str('accion'), ['recup_si', 'recup_no', 'recup_borrar'], true)) {
        $accion = post_str('accion'); $uid = (int)$u['id'];
        if (limite_sumar('salud', (string)$uid, 900) > 30) { http_response_code(429); $msgRecup = 'Demasiados cambios seguidos. Espera unos minutos.'; }
        elseif ($accion === 'recup_no') { consentimiento_registrar($uid, false, 'recuperacion'); $msgRecup = 'Autorización retirada. Tus respuestas quedan guardadas, pero ya no se muestran ni se usan.'; }
        elseif (post_str('acepto') !== '1') $msgRecup = 'Marca la casilla para continuar.';
        elseif ($accion === 'recup_si') { consentimiento_registrar($uid, true, 'recuperacion'); $msgRecup = 'Autorización registrada.'; }
        else { borrar_datos_recup($uid); $msgRecup = 'Se borraron tus respuestas de recuperación y molestias marcadas.'; }
    } elseif (in_array(post_str('accion'), ['mod_si', 'mod_no', 'mod_borrar'], true) && in_array(post_str('tipo'), array_keys(PANELES_MODULO), true)) {
        $accion = post_str('accion'); $uid = (int)$u['id']; $tipoMod = post_str('tipo');
        if (limite_sumar('salud', (string)$uid, 900) > 30) { http_response_code(429); $msgMod = 'Demasiados cambios seguidos. Espera unos minutos.'; }
        elseif ($accion === 'mod_no') {
            foreach ([$tipoMod, PANELES_MODULO[$tipoMod][3] ?? null] as $t) if ($t && consentimiento($uid, $t, CONSENTIMIENTOS[$t][0])) consentimiento_registrar($uid, false, $t);
            $msgMod = isset(PANELES_MODULO[$tipoMod][2]) ? 'Autorización retirada. Lo que anotaste queda guardado, pero ya no se muestra ni se usa.' : 'Autorización retirada. Ya no se enviará al coach IA.';
        }
        elseif (post_str('acepto') !== '1') $msgMod = 'Marca la casilla para continuar.';
        elseif ($accion === 'mod_si') { consentimiento_registrar($uid, true, $tipoMod); $msgMod = 'Autorización registrada.'; }
        elseif (isset(PANELES_MODULO[$tipoMod][2])) { if ($tipoMod === 'fotos') borrar_fotos($uid); else borrar_modulo($uid, $tipoMod); $msgMod = PANELES_MODULO[$tipoMod][2]; }
    } elseif (in_array(post_str('accion'), ['salud_si', 'salud_no', 'salud_borrar'], true)) {
        $accion = post_str('accion'); $uid = (int)$u['id'];
        if (limite_sumar('salud', (string)$uid, 900) > 30) { http_response_code(429); $msgSalud = 'Demasiados cambios seguidos. Espera unos minutos.'; }
        elseif ($accion === 'salud_no') { consentimiento_registrar($uid, false); $msgSalud = 'Autorización retirada. Tus datos quedan guardados, pero ya no se muestran ni se usan.'; }
        elseif (post_str('acepto') !== '1') $msgSalud = 'Marca la casilla para continuar.';
        elseif ($accion === 'salud_si') { consentimiento_registrar($uid, true); $msgSalud = 'Autorización registrada.'; }
        else { borrar_datos_salud($uid); $msgSalud = 'Se borraron tus medidas y molestias. Tu entrenamiento sigue igual.'; }
    } elseif (limite_sumar('cuenta', (string)$u['id'], 900) > 10) {
        http_response_code(429); $err = 'Demasiados intentos. Espera 15 minutos.';
    } elseif (post_str('accion') === 'borrar') {
        if (!password_verify(post_str('pw_borrar'), $h) || strtoupper(trim(post_str('confirma'))) !== 'BORRAR') {
            $err = 'Para borrar la cuenta escribe BORRAR y tu contraseña actual correcta.';
        } elseif (($fallo = stripe_cancelar_de($u)) !== '') {
            $err = $fallo;   // no se borra: si no, se seguiría cobrando a una cuenta que ya no existe
        } else {
            db()->prepare('DELETE FROM usuarios WHERE id = ?')->execute([$u['id']]);   // progreso, rutinas y tokens caen por ON DELETE CASCADE
            fotos_vaciar_carpeta((int)$u['id']);
            log_evento('cuenta_borrada', ['usuario' => (int)$u['id']]);
            cerrar_sesion();
            pagina_salida((int)$u['id']); exit;
        }
    } else {
        $new = post_str('nueva');
        if (!password_verify(post_str('actual'), $h)) $err = 'La contraseña actual no es correcta.';
        elseif (error_password($new) !== '') $err = error_password($new);
        elseif (!hash_equals($new, post_str('nueva2'))) $err = 'Las contraseñas nuevas no coinciden.';
        else {
            db()->prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $u['id']]);
            db()->prepare('UPDATE reset_tokens SET usado = 1 WHERE usuario_id = ?')->execute([$u['id']]);
            login_user((int)$u['id']);   // esta sesión sigue; las demás quedan cerradas
            log_evento('password_cambiada', ['usuario' => (int)$u['id']]);
            $msg = 'Contraseña actualizada.';
        }
    }
}
page_start('Cuenta', $u);
?>
<main>
<section class="first" style="padding-block:56px">
  <div class="wrap cuenta-grid">
    <div class="head"><div class="eyebrow">Cuenta</div><h2 style="margin-top:10px"><?= e($u['nombre']) ?></h2><p class="mut"><?= e($u['email']) ?></p></div>
    <?= aviso_verificacion($u) ?>
    <?php if (!empty($u['pro_bloqueo'])): ?><div class="alert" role="alert">Tu acceso Pro está suspendido por <?= $u['pro_bloqueo'] === 'disputa' ? 'una disputa del pago' : 'un reembolso' ?>. Si crees que es un error, escríbenos.</div><?php endif; ?>
    <?php if (($_GET['pago'] ?? '') === 'bloqueado'): ?><div class="alert" role="alert">No se puede iniciar otro pago mientras haya una disputa abierta o perdida.</div><?php endif; ?>
    <?php if (($_GET['pago'] ?? '') === 'verifica'): ?><div class="alert" role="alert">Antes de pagar, confirma tu correo.</div><?php endif; ?>
    <?php if (($_GET['pago'] ?? '') === 'ok'): ?><div class="alert ok" role="status">Pago recibido. Tu plan Pro se activa en unos segundos; recarga si aún no aparece.</div><?php endif; ?>
    <?php if (($_GET['pago'] ?? '') === 'error'): ?><div class="alert" role="alert">No se pudo iniciar el pago. Inténtalo de nuevo.</div><?php endif; ?>
    <form class="panel" method="post" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Seguridad</div><h3>Cambiar contraseña</h3>
      <?php if ($msg): ?><div class="alert ok" role="status"><?= e($msg) ?></div><?php endif; ?>
      <?php if ($err): ?><div class="alert" role="alert"><?= e($err) ?></div><?php endif; ?>
      <?= csrf_field() ?>
      <div class="field"><label for="actual">Contraseña actual</label><input class="input" id="actual" name="actual" type="password" autocomplete="current-password" required></div>
      <div class="field"><label for="nueva">Nueva contraseña</label><input class="input" id="nueva" name="nueva" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></div>
      <div class="field"><label for="nueva2">Repite la nueva</label><input class="input" id="nueva2" name="nueva2" type="password" autocomplete="new-password" required></div>
      <button class="btn gold" type="submit">Guardar contraseña</button>
    </form>
    <?php $salud = consentimiento_salud((int)$u['id']); $nMed = mediciones_guardadas((int)$u['id']); ?>
    <div class="panel" id="salud" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Privacidad</div><h3>Datos de salud</h3>
      <?php if ($msgSalud): ?><div class="alert ok" role="status"><?= e($msgSalud) ?></div><?php endif; ?>
      <p class="mut small">Estado: <b><?= $salud ? 'autorizado' : 'sin autorizar' ?></b>. Mediciones guardadas: <?= (int)$nMed ?>.</p>
      <?php if (!$salud): ?>
        <form method="post" style="display:flex;flex-direction:column;gap:12px"><?= csrf_field() ?><input type="hidden" name="accion" value="salud_si">
          <label class="small" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="acepto" value="1" required style="margin-top:4px"><span><?= e(SALUD_TEXTO) ?></span></label>
          <button class="btn gold" type="submit">Autorizar</button></form>
      <?php else: ?>
        <p class="mut small"><?= e(SALUD_TEXTO) ?></p>
        <form method="post"><?= csrf_field() ?><input type="hidden" name="accion" value="salud_no"><button class="btn" type="submit">Retirar autorización</button></form>
      <?php endif; ?>
      <form method="post" style="display:flex;flex-direction:column;gap:12px;border-top:1px solid var(--line);padding-top:14px"><?= csrf_field() ?><input type="hidden" name="accion" value="salud_borrar">
        <label class="small" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="acepto" value="1" required style="margin-top:4px"><span>Entiendo que se borran mis medidas y molestias y no se puede deshacer.</span></label>
        <button class="btn" type="submit">Borrar mis datos de salud</button></form>
    </div>
    <?php $recup = consentimiento_recup((int)$u['id']); ?>
    <div class="panel" id="recuperacion" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Privacidad</div><h3>Recuperación y molestias</h3>
      <?php if ($msgRecup): ?><div class="alert ok" role="status"><?= e($msgRecup) ?></div><?php endif; ?>
      <p class="mut small">Estado: <b><?= $recup ? 'autorizado' : 'sin autorizar' ?></b>.</p>
      <?php if (!$recup): ?>
        <form method="post" style="display:flex;flex-direction:column;gap:12px"><?= csrf_field() ?><input type="hidden" name="accion" value="recup_si">
          <label class="small" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="acepto" value="1" required style="margin-top:4px"><span><?= e(RECUP_TEXTO) ?></span></label>
          <button class="btn gold" type="submit">Permitir estas respuestas</button></form>
      <?php else: ?>
        <p class="mut small"><?= e(RECUP_TEXTO) ?></p>
        <form method="post"><?= csrf_field() ?><input type="hidden" name="accion" value="recup_no"><button class="btn" type="submit">Retirar autorización</button></form>
      <?php endif; ?>
      <form method="post" style="display:flex;flex-direction:column;gap:12px;border-top:1px solid var(--line);padding-top:14px"><?= csrf_field() ?><input type="hidden" name="accion" value="recup_borrar">
        <label class="small" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="acepto" value="1" required style="margin-top:4px"><span>Entiendo que se borran mis respuestas y molestias marcadas y no se puede deshacer.</span></label>
        <button class="btn" type="submit">Borrar estas respuestas</button></form>
    </div>
    <?php
    $uidP = (int)$u['id'];
    $casilla = fn(string $t) => '<label class="small" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="acepto" value="1" required style="margin-top:4px"><span>' . e($t) . '</span></label>';
    $form = fn(string $accion, string $tipo, string $dentro, string $boton, string $cls = '') => '<form method="post" action="cuenta.php#' . e($tipo) . '" style="display:flex;flex-direction:column;gap:12px">' . csrf_field()
        . '<input type="hidden" name="accion" value="' . $accion . '"><input type="hidden" name="tipo" value="' . e($tipo) . '">' . $dentro . '<button class="btn' . $cls . '" type="submit">' . e($boton) . '</button></form>';
    foreach (PANELES_MODULO as $tipo => $d): if (count($d) < 2) continue; $si = consentimiento($uidP, $tipo, CONSENTIMIENTOS[$tipo][0]); $ia = $d[3] ?? null; ?>
    <div class="panel" id="<?= e($tipo) ?>" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Privacidad</div><h3><?= e($d[0]) ?></h3>
      <?php if ($msgMod && ($tipoMod === $tipo || $tipoMod === $ia)): ?><div class="alert ok" role="status"><?= e($msgMod) ?></div><?php endif; ?>
      <p class="mut small">Estado: <b><?= $si ? 'autorizado' : 'sin autorizar' ?></b>.</p>
      <?php if (!$si) echo $form('mod_si', $tipo, $casilla(CONSENTIMIENTOS[$tipo][1]), 'Autorizar', ' gold');
      else { echo '<p class="mut small">' . e(CONSENTIMIENTOS[$tipo][1]) . '</p>', $form('mod_no', $tipo, '', 'Retirar autorización'); } ?>
      <?php if ($si && $ia): $siIa = consentimiento($uidP, $ia, CONSENTIMIENTOS[$ia][0]); ?>
        <div id="<?= e($ia) ?>" style="border-top:1px solid var(--line);padding-top:14px;display:flex;flex-direction:column;gap:12px"><b class="small"><?= e(PANELES_MODULO[$ia][0]) ?>: <?= $siIa ? 'autorizado' : 'sin autorizar' ?></b>
        <?php if (!$siIa) echo $form('mod_si', $ia, $casilla(CONSENTIMIENTOS[$ia][1]), 'Permitir que el coach lo use');
        else echo '<p class="mut small">' . e(CONSENTIMIENTOS[$ia][1]) . '</p>', $form('mod_no', $ia, '', 'Dejar de compartirlo'); ?></div>
      <?php endif; ?>
      <div style="border-top:1px solid var(--line);padding-top:14px"><?= $form('mod_borrar', $tipo, $casilla($d[1]), 'Borrar estos datos') ?></div>
    </div>
    <?php endforeach; ?>
    <div class="panel" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Tus datos</div><h3>Descargar o borrar</h3>
      <form method="post" action="exportar.php"><?= csrf_field() ?><button class="btn" type="submit">Descargar mis datos (JSON)</button></form>
      <?php if (fotos_lista((int)$u['id'])): ?><form method="post" action="exportar.php"><?= csrf_field() ?><input type="hidden" name="que" value="fotos"><button class="btn" type="submit">Descargar mis fotografías (ZIP)</button></form><?php endif; ?>
      <form method="post" style="display:flex;flex-direction:column;gap:12px;border-top:1px solid var(--line);padding-top:14px">
        <?= csrf_field() ?><input type="hidden" name="accion" value="borrar">
        <p class="mut small">Borrar la cuenta elimina para siempre tu perfil, progreso y rutinas. No se puede deshacer.</p>
        <div class="field"><label for="confirma">Escribe BORRAR para confirmar</label><input class="input" id="confirma" name="confirma" autocomplete="off" required></div>
        <div class="field"><label for="pw_borrar">Contraseña actual</label><input class="input" id="pw_borrar" name="pw_borrar" type="password" autocomplete="current-password" required></div>
        <button class="btn" type="submit" style="border-color:var(--ember);color:var(--ember)">Borrar mi cuenta</button>
      </form>
    </div>
    <div class="panel" id="suscripcion" style="padding:24px;display:flex;flex-direction:column;gap:14px;max-width:480px">
      <div class="eyebrow">Plan</div><h3>Tu suscripción</h3>
      <?php if (($_GET['pago'] ?? '') === 'error_cancelar'): ?><div class="alert" role="alert">No se pudo cambiar la renovación. Tu suscripción sigue como estaba; inténtalo de nuevo en un momento o usa «Gestionar suscripción».</div><?php endif; ?>
      <?php if (pago_fallido($u)): ?><div class="alert" role="alert">No pudimos cobrar tu suscripción. Revisa tu tarjeta para no perder el acceso Pro.
        <?php if (!empty($u['stripe_customer']) && stripe_ready()): ?><form method="post" action="pagar.php"><?= csrf_field() ?><input type="hidden" name="accion" value="portal"><button class="btn gold" type="submit">Actualizar método de pago</button></form><?php endif; ?></div><?php endif; ?>
      <p class="mut small">Plan actual: <b><?= $pro ? 'Pro' : 'Gratis' ?></b><?= $pro && $u['pro_hasta'] && empty($u['stripe_cancela']) ? '. Activo hasta el ' . e(date('d/m/Y', strtotime($u['pro_hasta']))) : '' ?>.</p>
      <?php if ($pro && !empty($u['stripe_cancela'])): ?><p>Tu plan Pro no se renovará. Sigue activo hasta el <b><?= e(date('d/m/Y', (int)$u['stripe_cancela'])) ?></b>.</p><?php endif; ?>
      <?php if ($pro): ?>
        <?php if (stripe_sub_viva($u) && stripe_ready()): $cancelada = !empty($u['stripe_cancela']); ?>
          <form method="post" action="pagar.php"><?= csrf_field() ?><input type="hidden" name="accion" value="<?= $cancelada ? 'reactivar' : 'cancelar' ?>"><button class="btn<?= $cancelada ? ' gold' : '' ?>" type="submit"><?= $cancelada ? 'Reactivar la renovación' : 'Cancelar al final del periodo' ?></button></form>
        <?php endif; ?>
        <?php if (!empty($u['stripe_customer']) && stripe_ready()): ?><form method="post" action="pagar.php"><?= csrf_field() ?><input type="hidden" name="accion" value="portal"><button class="btn" type="submit">Gestionar suscripción</button></form><?php endif; ?>
      <?php elseif (stripe_ready()): ?>
        <form method="post" action="pagar.php"><?= csrf_field() ?><button class="btn gold" type="submit">Hazte Pro</button></form>
      <?php else: ?><p class="mut small">El pago en línea llega pronto.</p><?php endif; ?>
      <p class="small"><a href="planes.php">Comparar los planes</a></p>
      <?php if (es_admin($u)): ?><p class="small"><a href="admin.php">Panel de administración</a></p><?php endif; ?>
    </div>
    <div class="pricing">
      <div class="panel price<?= $pro ? '' : ' pro' ?>">
        <h3>Gratis <?= $pro ? '' : '· tu plan' ?></h3>
        <ul><li>Programas de 4 a 12 semanas con registro</li><li>Progreso guardado</li><li><?= $lim ?: 'Sin límite de' ?> rutinas generadas al mes</li></ul>
      </div>
      <div class="panel price<?= $pro ? ' pro' : '' ?>">
        <h3>Pro <?= $pro ? '· tu plan' : '' ?></h3><p class="mut small"><?= e(precio_pro_texto()) ?></p>
        <ul><li>Rutinas sin límite</li><li>Coach IA</li></ul>
      </div>
    </div>
  </div>
</section>
</main>
<?php page_end();
