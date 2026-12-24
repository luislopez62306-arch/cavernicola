<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
require __DIR__ . '/../src/admin.php';
require __DIR__ . '/../src/salud.php';
require __DIR__ . '/../src/ia_consumo.php';
$u = require_admin();   // antes que nada: quien no administra no llega a ver ni el formulario
$yo = (int)$u['id'];
if (!admin_confirmado()) {
    $fallo = '';
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && post_str('accion') === 'confirmar') {
        csrf_check($_POST['csrf'] ?? null);
        $st = db()->prepare('SELECT password_hash FROM usuarios WHERE id = ?'); $st->execute([$yo]);
        if (limite_sumar('admin-clave', (string)$yo, 900) > 10) { http_response_code(429); $fallo = 'Demasiados intentos. Espera 15 minutos.'; }
        elseif (password_verify(post_str('password'), (string)$st->fetchColumn())) { limite_borrar('admin-clave', (string)$yo); $_SESSION['auth'] = time(); auditar($yo, 'panel_abierto'); redirect('admin.php'); }
        else { $fallo = 'La contraseña no es correcta.'; log_evento('admin_clave_fallida', ['admin' => $yo]); }
    }
    page_start('Administración', $u); ?>
<main><section class="first" style="padding-block:56px"><div class="wrap" style="max-width:480px"><h1>Administración</h1><p class="mut">Confirma tu contraseña para abrir el panel.</p>
  <form method="post" style="display:flex;flex-direction:column;gap:14px;margin-top:20px"><?php if ($fallo): ?><div class="alert" role="alert"><?= e($fallo) ?></div><?php endif; ?><?= csrf_field() ?><input type="hidden" name="accion" value="confirmar">
    <div class="field"><label for="password">Contraseña</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required></div><button class="btn gold" type="submit">Abrir el panel</button></form></div></section></main>
<?php page_end(); exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check($_POST['csrf'] ?? null);
    if (limite_sumar('admin', (string)$yo, 600) > 120) { http_response_code(429); exit('Demasiados cambios seguidos. Espera unos minutos.'); }
    $accion = post_str('accion'); $id = (int)post_str('id');
    $volver = 'resumen'; $aviso = 'ok';
    if ($accion === 'cuota') {
        $volver = 'usuarios'; $quien = (int)post_str('usuario'); $v = [];
        foreach (['dia', 'mes'] as $k) {
            $t = trim(post_str($k));
            if ($t === '') $v[$k] = null;
            elseif (ctype_digit($t) && (int)$t <= 100000) $v[$k] = (int)$t;
            else $aviso = 'mal';
        }
        if ($aviso === 'ok' && admin_uno('SELECT COUNT(*) FROM usuarios WHERE id = ?', [$quien])) {
            db_tx(function (PDO $pdo) use ($quien, $v): void {
                $pdo->prepare('DELETE FROM cuotas WHERE usuario_id = ?')->execute([$quien]);
                if (($v['dia'] ?? null) !== null || ($v['mes'] ?? null) !== null)
                    $pdo->prepare('INSERT INTO cuotas (usuario_id, ia_dia, ia_mes, actualizado) VALUES (?, ?, ?, ?)')->execute([$quien, $v['dia'] ?? null, $v['mes'] ?? null, now()]);
            });
            auditar($yo, 'cuota', 'cuenta ' . $quien, 'día ' . ($v['dia'] ?? 'por defecto') . ', mes ' . ($v['mes'] ?? 'por defecto'));
        } else $aviso = 'mal';
    } elseif ($accion === 'ia') {
        $volver = 'ia'; $apagar = post_str('apagar') === '1';
        ia_interruptor($apagar); auditar($yo, $apagar ? 'ia_apagar' : 'ia_encender');
    } elseif ($accion === 'incidencia_nueva') {
        $volver = 'incidencias'; $titulo = trim(post_str('titulo')); $sev = post_str('severidad');
        if ($titulo === '' || !in_array($sev, ['baja', 'media', 'alta'], true)) $aviso = 'mal';
        else {
            db()->prepare("INSERT INTO incidencias (titulo, severidad, estado, notas, creada, actualizada) VALUES (?, ?, 'abierta', ?, ?, ?)")
                ->execute([mb_substr($titulo, 0, 120), $sev, mb_substr(trim(post_str('notas')), 0, 2000), now(), now()]);
            auditar($yo, 'incidencia_nueva', '', $sev);
        }
    } elseif ($accion === 'incidencia_nota' || $accion === 'incidencia_cerrar') {
        $volver = 'incidencias';
        $f = admin_todo('SELECT notas, estado FROM incidencias WHERE id = ?', [$id])[0] ?? null;
        $nota = mb_substr(trim(post_str('notas')), 0, 2000);
        if (!$f || $f['estado'] !== 'abierta' || ($accion === 'incidencia_nota' && $nota === '')) $aviso = 'mal';
        else {
            if ($accion === 'incidencia_cerrar') db()->prepare("UPDATE incidencias SET estado = 'cerrada', actualizada = ? WHERE id = ?")->execute([now(), $id]);
            else db()->prepare('UPDATE incidencias SET notas = ?, actualizada = ? WHERE id = ?')->execute([mb_substr(trim($f['notas'] . "\n" . date('d/m H:i') . ' · ' . $nota), -8000), now(), $id]);
            auditar($yo, $accion, 'incidencia ' . $id);
        }
    } elseif ($accion === 'alerta_resolver' || $accion === 'alerta_incidencia') {
        $volver = 'sistema';
        $a = admin_todo('SELECT codigo, clave, detalle FROM alertas WHERE id = ?', [$id])[0] ?? null;
        if (!$a) $aviso = 'mal';
        elseif ($accion === 'alerta_resolver') { alerta_resolver($a['codigo'], $a['clave']); auditar($yo, 'alerta_resolver', $a['codigo']); }
        else {
            db()->prepare("INSERT INTO incidencias (titulo, severidad, estado, notas, creada, actualizada) VALUES (?, 'media', 'abierta', ?, ?, ?)")
                ->execute([mb_substr('Alerta: ' . $a['codigo'], 0, 120), $a['detalle'], now(), now()]);
            auditar($yo, 'incidencia_nueva', $a['codigo'], 'desde una alerta'); $volver = 'incidencias';
        }
    } else { http_response_code(400); exit('Acción desconocida.'); }
    redirect('admin.php?s=' . $volver . '&r=' . $aviso);
}

$secciones = ['resumen' => 'Resumen', 'usuarios' => 'Usuarios', 'pagos' => 'Cobros', 'ia' => 'IA', 'sistema' => 'Sistema', 'incidencias' => 'Incidencias', 'auditoria' => 'Registro'];
$s = is_string($_GET['s'] ?? null) && isset($secciones[$_GET['s']]) ? $_GET['s'] : 'resumen';
$pag = max(1, min(100000, (int)(is_string($_GET['p'] ?? null) ? $_GET['p'] : 1)));
$desde = ($pag - 1) * ADMIN_POR_PAGINA;
$q = is_string($_GET['q'] ?? null) ? mb_substr(trim($_GET['q']), 0, 100) : '';

function paginas(int $total, int $pag, string $base): void {
    $n = max(1, (int)ceil($total / ADMIN_POR_PAGINA));
    echo '<nav class="paginas" aria-label="Páginas"><span class="mut small">', $total, ' en total · página ', min($pag, $n), ' de ', $n, '</span>';
    if ($pag > 1) echo '<a class="btn" href="', e($base . '&p=' . min($pag - 1, $n)), '">Anterior</a>';
    if ($pag < $n) echo '<a class="btn" href="', e($base . '&p=' . ($pag + 1)), '">Siguiente</a>';
    echo '</nav>';
}
/** Tabla desplazable y accesible por teclado. Las celdas ya vienen escapadas. */
function tabla(string $titulo, array $cab, array $filas, string $vacio = 'Nada que mostrar.'): void {
    echo '<h3>', e($titulo), '</h3>';
    if (!$filas) { echo '<p class="vacio">', e($vacio), '</p>'; return; }
    echo '<div class="tabla', count($cab) > 3 ? ' ancha' : '', '" role="region" aria-label="', e($titulo), '" tabindex="0"><table><thead><tr>';
    foreach ($cab as $c) echo '<th scope="col">', e($c), '</th>';
    echo '</tr></thead><tbody>';
    foreach ($filas as $f) { echo '<tr>'; foreach ($f as $c) echo '<td>', $c, '</td>'; echo '</tr>'; }
    echo '</tbody></table></div>';
}
function cifra(string $id, string $nombre, $valor, string $nota = ''): void {
    echo '<div class="cifra"><span class="mut small">', e($nombre), '</span> <b data-cifra="', e($id), '">', e($valor), '</b>', $nota !== '' ? ' <span class="mut small">' . e($nota) . '</span>' : '', '</div>';
}

page_start('Administración', $u);
?>
<main id="main"><div class="wrap admin">
  <h2>Administración</h2>
  <nav class="admin-nav" aria-label="Secciones de administración">
    <?php foreach ($secciones as $k => $n): ?><a href="admin.php?s=<?= $k ?>"<?= $k === $s ? ' aria-current="page"' : '' ?>><?= $n ?></a><?php endforeach; ?>
  </nav>
  <?php if (($_GET['r'] ?? '') === 'ok'): ?><div class="alert ok" role="status">Cambio guardado.</div><?php endif; ?>
  <?php if (($_GET['r'] ?? '') === 'mal'): ?><div class="alert" role="alert">No se guardó: revisa los datos.</div><?php endif; ?>

<?php if ($s === 'resumen'): $r = admin_resumen(); ?>
  <div class="cifras">
    <?php cifra('registrados', 'Cuentas registradas', $r['registrados'], $r['nuevos30'] . ' nuevas en 30 días');
    cifra('activos7', 'Activas en 7 días', $r['activos7'], $r['activos30'] . ' en 30 días');
    cifra('entrenan7', 'Con entrenamientos en 7 días', $r['entrenan7']);
    cifra('retencion', 'Vuelven a la semana siguiente', $r['retencion'], 'de ' . $r['retencion_base'] . ' activas hace 8–14 días');
    cifra('gratis', 'Plan gratis', $r['gratis']); cifra('pro', 'Plan Pro', $r['pro']); cifra('conversion', 'Conversión a Pro', $r['conversion']); ?>
  </div>
  <?php tabla('Estado de pagos', ['Situación', 'Cuentas'], array_map(fn($k, $v) => [e($k), $v], array_keys($e = admin_estado_pagos()), $e)); ?>

<?php elseif ($s === 'usuarios'):
    $donde = ''; $args = [];
    if ($q !== '') { $donde = " WHERE u.email LIKE ? ESCAPE '!'"; $args[] = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $q) . '%'; }
    $total = admin_uno('SELECT COUNT(*) FROM usuarios u' . $donde, $args);
    $st = db()->prepare('SELECT u.id, u.email, u.nombre, u.plan, u.pro_hasta, u.pro_bloqueo, u.stripe_sub, u.email_estado, u.creado, c.ia_dia, c.ia_mes,
        (SELECT MAX(dia) FROM actividad a WHERE a.usuario_id = u.id) AS ultimo,
        (SELECT COUNT(*) FROM ia_consumo i WHERE i.usuario_id = u.id AND i.creado >= ? AND i.estado <> \'fallida\') AS ia
        FROM usuarios u LEFT JOIN cuotas c ON c.usuario_id = u.id' . $donde . ' ORDER BY u.id DESC LIMIT ' . ADMIN_POR_PAGINA . ' OFFSET ' . (int)$desde);
    $st->execute(array_merge([strtotime(date('Y-m-01'))], $args));
    $filas = array_map(function ($f) {
        $id = (int)$f['id'];
        return [$id, e($f['email']) . '<br><span class="mut small">' . e($f['nombre']) . '</span>', is_pro($f) ? 'Pro' : 'Gratis',
            e($f['email_estado'] === 'pendiente' ? 'sin confirmar' : 'confirmado'), e(substr((string)$f['creado'], 0, 10)), e($f['ultimo'] ?? '—'), (int)$f['ia'],
            '<form method="post" class="cuota">' . csrf_field() . '<input type="hidden" name="accion" value="cuota"><input type="hidden" name="usuario" value="' . $id . '">'
            . '<input class="input" name="dia" inputmode="numeric" size="4" value="' . e($f['ia_dia'] ?? '') . '" placeholder="día" aria-label="Consultas de IA al día, cuenta ' . $id . '">'
            . '<input class="input" name="mes" inputmode="numeric" size="5" value="' . e($f['ia_mes'] ?? '') . '" placeholder="mes" aria-label="Consultas de IA al mes, cuenta ' . $id . '">'
            . '<button class="btn" type="submit">Guardar</button></form>'];
    }, $st->fetchAll()); ?>
  <form method="get" class="busca"><input type="hidden" name="s" value="usuarios"><label for="q">Buscar por correo</label><input class="input" id="q" name="q" value="<?= e($q) ?>"><button class="btn" type="submit">Buscar</button></form>
  <?php tabla('Cuentas', ['N.º', 'Cuenta', 'Plan', 'Correo', 'Alta', 'Último uso', 'IA este mes', 'Cuota propia (vacío = general)'], $filas);
    paginas($total, $pag, 'admin.php?s=usuarios&q=' . rawurlencode($q)); ?>

<?php elseif ($s === 'pagos'): ?>
  <p class="mut small">Solo cuenta el dinero que Stripe ha confirmado con un aviso firmado, desde que se instaló esta versión. No incluye comisiones ni impuestos.</p>
  <?php foreach (['Este mes' => strtotime(date('Y-m-01')), 'Desde el principio' => 0] as $nombre => $d): $i = admin_ingresos($d); ?>
    <h3><?= e($nombre) ?></h3>
    <?php if (!$i): ?><p class="vacio">Sin cobros confirmados.</p><?php endif; foreach ($i as $m => $v): ?>
      <dl class="dinero"><dt>Cobrado</dt><dd><?= e(admin_importe($v['cobro'], $m)) ?></dd><dt>Devuelto</dt><dd><?= e(admin_importe($v['devolucion'], $m)) ?></dd><dt>Neto</dt><dd><?= e(admin_importe($v['cobro'] - $v['devolucion'], $m)) ?></dd></dl>
  <?php endforeach; endforeach;
    tabla('Estado de pagos', ['Situación', 'Cuentas'], array_map(fn($k, $v) => [e($k), $v], array_keys($e = admin_estado_pagos()), $e));
    $total = admin_uno('SELECT COUNT(*) FROM pagos');
    tabla('Movimientos', ['Fecha', 'Tipo', 'Importe', 'Cuenta'], array_map(fn($f) => [e(date('d/m/Y', (int)$f['creado'])), $f['tipo'] === 'cobro' ? 'Cobro' : 'Devolución', e(admin_importe((int)$f['importe'], $f['moneda'])), $f['usuario_id'] ? (int)$f['usuario_id'] : 'cuenta borrada o desconocida'],
        admin_todo('SELECT tipo, importe, moneda, creado, usuario_id FROM pagos ORDER BY creado DESC, id LIMIT ' . ADMIN_POR_PAGINA . ' OFFSET ' . (int)$desde)));
    paginas($total, $pag, 'admin.php?s=pagos'); ?>

<?php elseif ($s === 'ia'):
    $mes = strtotime(date('Y-m-01')); $apagada = ia_apagada(); $g = ia_gastado(db(), null, $mes);
    $filas = [];
    $nombres = ['confirmado' => 'Confirmado', 'estimado' => 'Estimado', 'desconocido' => 'Desconocido', 'sin_cobro' => 'Sin cobro'];
    $por = [];
    foreach (admin_todo('SELECT certeza, COUNT(*) AS n, SUM(CASE WHEN estado = \'reservada\' THEN coste_reservado ELSE COALESCE(coste, coste_reservado) END) AS c,
        SUM(CASE WHEN estado = \'reservada\' THEN tokens_reservados ELSE tokens_entrada + tokens_salida END) AS t FROM ia_consumo WHERE creado >= ? GROUP BY certeza', [$mes]) as $f) $por[$f['certeza']] = $f;
    foreach ($nombres as $k => $n) if (isset($por[$k])) $filas[] = [$n, (int)$por[$k]['n'] . ' consulta(s)', e(ia_dinero($k === 'sin_cobro' ? 0 : $por[$k]['c'])), (int)$por[$k]['t']];
    ?>
  <p><b><?= $apagada ? 'La IA está apagada.' : 'La IA está encendida.' ?></b> <span class="mut small">Apagarla no afecta a las rutinas ni a las respuestas por reglas.</span></p>
  <form method="post"><?= csrf_field() ?><input type="hidden" name="accion" value="ia"><input type="hidden" name="apagar" value="<?= $apagada ? '0' : '1' ?>"><button class="btn<?= $apagada ? ' gold' : '' ?>" type="submit"><?= $apagada ? 'Encender la IA' : 'Apagar la IA' ?></button></form>
  <?php tabla('Consumo de este mes por certeza', ['Certeza', 'Consultas', 'Coste', 'Tokens'], $filas, 'Sin consultas este mes.'); ?>
  <p class="mut small">Total del mes que cuenta contra los límites: <?= (int)$g['n'] ?> consultas, <?= e(ia_dinero($g['coste'])) ?>. El coste sale de tus tarifas de config.php; compáralo con la factura del proveedor.</p>

<?php elseif ($s === 'sistema'):
    $nombres = ['base_de_datos' => 'Base de datos', 'esquema' => 'Tablas al día', 'registro' => 'Registro de errores', 'copia' => 'Copia reciente', 'clave_copias' => 'Clave de las copias', 'reconciliacion' => 'Reconciliación con Stripe', 'duplicadas' => 'Cobros repetidos', 'fotografias' => 'Fotografías privadas', 'fotos_cifradas' => 'Cifrado de fotografías', 'direccion' => 'Dirección pública', 'aviso_por_correo' => 'Avisos por correo'];
    tabla('Estado de los servicios', ['Comprobación', 'Estado', 'Detalle'], array_map(fn($k, $v) => [e($nombres[$k] ?? $k), $v['ok'] ? 'Bien' : ($v['critico'] ? 'Fallo' : 'Revisar'), e($v['detalle'])], array_keys($c = salud_comprobar()), $c));
    $copia = sistema_leer('ultima_copia'); ?>
  <h3>Copias de seguridad</h3>
  <p>Última copia: <b><?= $copia ? e($copia['actualizado']) : 'nunca' ?></b>. <span class="mut small">Se hacen con <code>php bin/backup.php</code>; restaurar está en el manual.</span></p>
  <?php tabla('Alertas abiertas', ['Código', 'Detalle', 'Veces', 'Última', 'Acciones'], array_map(function ($a) {
        $f = fn(string $accion, string $texto) => '<form method="post">' . csrf_field() . '<input type="hidden" name="accion" value="' . $accion . '"><input type="hidden" name="id" value="' . (int)$a['id'] . '"><button class="btn" type="submit">' . $texto . '</button></form>';
        return [e($a['codigo']), e($a['detalle']), (int)$a['veces'], e($a['ultima']), $f('alerta_resolver', 'Resuelta') . $f('alerta_incidencia', 'Abrir incidencia')];
    }, admin_todo('SELECT id, codigo, detalle, veces, ultima FROM alertas WHERE resuelta IS NULL ORDER BY ultima DESC LIMIT 50')), 'No hay alertas abiertas.');
    $err = admin_errores();
    tabla('Errores del sistema (7 días)', ['Dónde', 'Veces'], array_map(fn($k, $v) => [e($k), $v], array_keys($err), $err), 'Sin errores registrados.');
    $cf = admin_configuracion();
    tabla('Configuración (las claves nunca se muestran)', ['Ajuste', 'Valor'], array_map(fn($k, $v) => [e($k), e($v)], array_keys($cf), $cf)); ?>

<?php elseif ($s === 'incidencias'): $total = admin_uno('SELECT COUNT(*) FROM incidencias'); ?>
  <form method="post" class="panel admin-form"><?= csrf_field() ?><input type="hidden" name="accion" value="incidencia_nueva">
    <h3>Nueva incidencia</h3>
    <div class="field"><label for="titulo">Qué pasa</label><input class="input" id="titulo" name="titulo" maxlength="120" required></div>
    <div class="field"><label for="severidad">Gravedad</label><select class="input" id="severidad" name="severidad"><option value="baja">Baja</option><option value="media" selected>Media</option><option value="alta">Alta</option></select></div>
    <div class="field"><label for="notas">Notas (sin datos personales)</label><textarea class="input" id="notas" name="notas" rows="3" maxlength="2000"></textarea></div>
    <button class="btn gold" type="submit">Abrir</button></form>
  <?php $lista = admin_todo("SELECT * FROM incidencias ORDER BY CASE estado WHEN 'abierta' THEN 0 ELSE 1 END, id DESC LIMIT " . ADMIN_POR_PAGINA . ' OFFSET ' . (int)$desde);
    if (!$lista): ?><p class="vacio">No hay incidencias.</p><?php endif;
    foreach ($lista as $i): $id = (int)$i['id']; ?>
    <article class="panel admin-form" aria-labelledby="inc<?= $id ?>">
      <h3 id="inc<?= $id ?>"><?= e($i['titulo']) ?></h3>
      <p class="mut small">Gravedad <?= e($i['severidad']) ?> · <?= e($i['estado']) ?> · abierta <?= e($i['creada']) ?></p>
      <?php if ($i['notas'] !== ''): ?><p class="notas"><?= e($i['notas']) ?></p><?php endif; ?>
      <?php if ($i['estado'] === 'abierta'): ?>
        <form method="post" class="admin-fila"><?= csrf_field() ?><input type="hidden" name="accion" value="incidencia_nota"><input type="hidden" name="id" value="<?= $id ?>"><input class="input" name="notas" maxlength="2000" required aria-label="Nota para la incidencia <?= $id ?>"><button class="btn" type="submit">Añadir nota</button></form>
        <form method="post"><?= csrf_field() ?><input type="hidden" name="accion" value="incidencia_cerrar"><input type="hidden" name="id" value="<?= $id ?>"><button class="btn" type="submit">Cerrar incidencia</button></form>
      <?php endif; ?>
    </article>
  <?php endforeach; paginas($total, $pag, 'admin.php?s=incidencias'); ?>

<?php else: $total = admin_uno('SELECT COUNT(*) FROM admin_auditoria');
    tabla('Acciones administrativas', ['Fecha', 'Quién', 'Acción', 'Sobre', 'Detalle'], array_map(fn($f) => [e($f['creado']), $f['admin_id'] ? 'cuenta ' . (int)$f['admin_id'] : 'consola', e($f['accion']), e($f['objetivo']), e($f['detalle'])],
        admin_todo('SELECT * FROM admin_auditoria ORDER BY id DESC LIMIT ' . ADMIN_POR_PAGINA . ' OFFSET ' . (int)$desde)));
    paginas($total, $pag, 'admin.php?s=auditoria');
endif; ?>
</div></main>
<?php page_end();
