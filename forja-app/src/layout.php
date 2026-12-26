<?php
declare(strict_types=1);

function page_start(string $title, ?array $user = null, array $links = []): void {
    $name = e(cfg('app_name', 'RIR Hipertrofia'));
    ?><!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title><?= e($title) ?> · <?= $name ?></title>
<meta name="description" content="Programas de entrenamiento de 4 a 12 semanas con calentamiento, registro de cada serie y progresión explicada.">
<meta property="og:title" content="<?= $name ?>"><meta property="og:description" content="Cada serie cuenta.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 32 32%27%3E%3Crect width=%2732%27 height=%2732%27 rx=%276%27 fill=%27%23191C1F%27/%3E%3Crect x=%274%27 y=%275%27 width=%275%27 height=%2722%27 rx=%271%27 fill=%27%23E5483D%27/%3E%3Crect x=%2710.5%27 y=%278%27 width=%275%27 height=%2716%27 rx=%271%27 fill=%27%234A86E8%27/%3E%3Crect x=%2717%27 y=%2711%27 width=%275%27 height=%2710%27 rx=%271%27 fill=%27%23F0BE2E%27/%3E%3Crect x=%2723.5%27 y=%2713%27 width=%275%27 height=%276%27 rx=%271%27 fill=%27%2333A86A%27/%3E%3C/svg%3E">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#0E1110">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="RIR">
<link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png">
<script nonce="<?= csp_nonce() ?>">try{var th=localStorage.getItem("rir-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=th}catch(e){}</script>
<link rel="preload" href="assets/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="assets/style.css?v=25">
<link rel="stylesheet" href="assets/diseno.css?v=25">
</head>
<body>
<a class="skip" href="#main">Saltar al contenido</a>
<nav class="nav<?= $links ? ' nav-many' : '' ?>" aria-label="Principal">
  <div class="wrap">
    <a class="brand" href="<?= $user ? 'app.php' : 'index.php' ?>" aria-label="RIR, inicio"><svg class="plates" width="30" height="22" viewBox="0 0 30 22" aria-hidden="true"><rect x="0" y="0" width="6" height="22" rx="1.5" fill="var(--p0)"/><rect x="8" y="2" width="6" height="18" rx="1.5" fill="var(--p1)"/><rect x="16" y="4" width="6" height="14" rx="1.5" fill="var(--p2)"/><rect x="24" y="6" width="6" height="10" rx="1.5" fill="var(--p3)"/></svg>RIR</a>
    <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="navMenu"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>Menú</button>
    <ul id="navMenu">
      <?php foreach ($links as $href => $label): ?>
        <li><a href="<?= e($href) ?>"><?= e($label) ?></a></li>
      <?php endforeach; ?>
      <?php if ($user): ?>
        <?php if (!$links): ?><li><a href="app.php">Mi plan</a></li><li><a href="app.php#coach">Coach</a></li><?php endif; ?>
        <li><a href="cuenta.php">Cuenta</a></li>
        <li><a href="salir.php?c=<?= e(csrf_token()) ?>">Salir</a></li>
      <?php else: ?>
        <li><a href="entrar.php">Entrar</a></li>
        <li><a class="cta-link" href="registro.php">Crear cuenta</a></li>
      <?php endif; ?>
    </ul>
    <button type="button" class="theme-btn" id="themeBtn" aria-label="Cambiar a tema claro">Claro</button>
  </div>
</nav>
<?php
}

function page_end(): void {
    ?>
<footer><div class="wrap"><span><?= e(cfg('app_name', 'RIR Hipertrofia')) ?></span><span><a href="terminos.php">Términos</a> · <a href="privacidad.php">Privacidad</a><?php $sop = (string)cfg('soporte_correo', ''); if (filter_var($sop, FILTER_VALIDATE_EMAIL)): ?> · <a href="mailto:<?= e($sop) ?>?subject=<?= rawurlencode('Aviso sobre ' . cfg('app_name', 'la app')) ?>">Avisar de un problema</a><?php endif; ?></span><span>Este plan no sustituye la valoración de un profesional de la salud. Ante dolor agudo, detén el ejercicio.</span></div></footer>
<?php if (!empty($_SESSION['uid'])): ?>
<script nonce="<?= csp_nonce() ?>">document.addEventListener('click',function(e){if(!e.target.closest||!e.target.closest('a[href^="salir.php"]'))return;var u='<?= (int)$_SESSION['uid'] ?>',p=false;try{p=!!(localStorage.getItem('rir-pend-'+u)||localStorage.getItem('rir-modpend-'+u)||localStorage.getItem('rir-descartado-'+u)||localStorage.getItem('rir-conflictos-'+u));}catch(x){}if(p&&!confirm('Tienes cambios sin sincronizar o sin resolver en este dispositivo y se borrarán si sales. Para enviarlos, cancela y abre Mi plan. ¿Salir de todos modos?'))e.preventDefault();});</script>
<?php endif; ?>
<script nonce="<?= csp_nonce() ?>">(function(){var b=document.getElementById('themeBtn');if(!b)return;window.RIR_THEME=true;function d(){var l=document.documentElement.dataset.theme==='light';b.textContent=l?'Oscuro':'Claro';b.setAttribute('aria-label',l?'Cambiar a tema oscuro':'Cambiar a tema claro');var m=document.querySelector('meta[name=theme-color]');if(m)m.content=l?'#F0F2EE':'#0E1110';}b.addEventListener('click',function(){var n=document.documentElement.dataset.theme==='light'?'dark':'light';document.documentElement.dataset.theme=n;try{localStorage.setItem('rir-theme',n)}catch(e){}d();});d();})();
(function(){var n=document.querySelector('.nav'),b=n&&n.querySelector('.nav-toggle'),m=n&&n.querySelector('#navMenu');if(!b||!m||n.dataset.menu)return;n.dataset.menu='1';function set(o){b.setAttribute('aria-expanded',String(o));n.classList.toggle('open',o);}b.addEventListener('click',function(){set(b.getAttribute('aria-expanded')!=='true');});m.addEventListener('click',function(e){if(e.target.closest('a'))set(false);});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&n.classList.contains('open')){set(false);b.focus();}});document.addEventListener('click',function(e){if(n.classList.contains('open')&&!n.contains(e.target))set(false);});})();</script>
</body>
</html>
<?php
}

/** Las dos caras del coach: conversar (en la app) y crear una rutina (generador.php). */
function coach_pestanas(string $activa): void { ?>
<nav class="pestanas" aria-label="Secciones del coach"><a href="app.php#coach"<?= $activa === 'chat' ? ' aria-current="page"' : '' ?>>Conversar</a><a href="generador.php"<?= $activa === 'rutina' ? ' aria-current="page"' : '' ?>>Crear rutina</a></nav>
<?php }

/** Pinta una rutina (de reglas o IA). Todo el texto pasa por e(). */
function render_rutina(array $r): void {
    require_once __DIR__ . '/texto_seguro.php';
    $r = rutina_segura($r);   // también limpia rutinas guardadas con reglas antiguas
    ?>
    <div class="panel gen-meta">
      <div class="eyebrow">Rutina</div>
      <h3 style="font-size:34px"><?= e($r['nombre'] ?? 'Rutina') ?></h3>
      <p class="mut"><?= e($r['resumen'] ?? '') ?></p>
      <?php foreach (['motivo' => 'Por qué este reparto', 'avisos' => 'Ten en cuenta'] as $c => $t) if (!empty($r[$c])): ?><div class="porque"><b><?= e($t) ?></b><?php foreach ((array)$r[$c] as $x): ?><p><?= e((string)$x) ?></p><?php endforeach; ?></div><?php endif; ?>
    </div>
    <?php if (!empty($r['presupuesto'])): $mus = json_decode((string)file_get_contents(__DIR__ . '/../data/reglas.json'), true)['musculos']; ?>
      <div class="panel gen-vol"><h4>Series por músculo</h4><p class="mut">Objetivo y máximo son referencias orientativas para tu nivel, no una medida exacta.</p>
        <div class="tbl"><table style="min-width:0"><tr><th>Músculo</th><th>Directas</th><th>Indirectas</th><th>Objetivo</th><th>Máximo</th></tr>
        <?php foreach ($r['presupuesto'] as $x) if (is_array($x) && (($x['directas'] ?? 0) || ($x['indirectas'] ?? 0))): ?><tr><td><?= e($mus[$x['m'] ?? ''] ?? '') ?></td><td class="num"><?= (int)$x['directas'] ?></td><td class="num"><?= (int)$x['indirectas'] ?></td><td class="num"><?= (int)($x['objetivo'] ?? 0) ?></td><td class="num"><?= (int)$x['techo'] ?></td></tr><?php endif; ?>
        </table></div></div>
    <?php endif; ?>
    <?php foreach (($r['dias'] ?? []) as $i => $d): ?>
      <div class="panel gday">
        <h3>Día <?= $i + 1 ?> · <?= e($d['nombre'] ?? '') ?></h3>
        <?php if (!empty($d['minutos'])): ?><p class="mut small">Unos <?= (int)$d['minutos'] ?> minutos.</p><?php endif; ?>
        <div class="tbl"><table>
          <tr><th>#</th><th>Ejercicio</th><th>Músculo</th><th>Series × reps</th><th>RIR</th><th>Tempo</th><th>Descanso</th></tr>
          <?php foreach (($d['ejercicios'] ?? []) as $k => $x): ?>
            <tr>
              <td class="num"><?= $k + 1 ?></td>
              <td class="ex-c"><b><?= e($x['nombre'] ?? '') ?></b><small><?= e($x['tecnica'] ?? '') ?></small><small>Alternativa: <?= e($x['alternativa'] ?? '') ?></small></td>
              <td><?= e($x['musculo'] ?? '') ?></td>
              <td class="num"><?= e(($x['series'] ?? '') . (!empty($x['extra']) ? ' + ' . (int)$x['extra'] : '') . ' × ' . ($x['reps'] ?? '')) ?></td>
              <td class="num"><?= e($x['rir'] ?? '') ?></td>
              <td class="num"><?= e($x['tempo'] ?? '') ?></td>
              <td><?= e($x['descanso'] ?? '') ?></td>
            </tr>
          <?php endforeach; ?>
        </table></div>
        <?php if (!empty($d['finisher'])): ?><div class="fin" style="margin-top:12px"><b>Finisher</b><?= e($d['finisher']) ?></div><?php endif; ?>
      </div>
    <?php endforeach; ?>
    <?php if (!empty($r['notas'])): ?>
      <div class="panel gen-meta"><div class="eyebrow">Notas del coach</div>
        <ul style="margin:0;padding-left:18px;font-size:14px;color:#D4D4D8;display:flex;flex-direction:column;gap:4px">
          <?php foreach ($r['notas'] as $n): ?><li><?= e($n) ?></li><?php endforeach; ?>
        </ul></div>
    <?php endif;
}

/** Pantalla de acceso dividida: lado de marca + formulario. */
function auth_open(string $eyebrow, string $titulo, string $sub): void {
    ?>
<main class="auth2">
  <aside class="auth-brand" aria-hidden="true">
    <div class="ab-plates"><i style="background:var(--p0);height:100%"></i><i style="background:var(--p1);height:86%"></i><i style="background:var(--p2);height:72%"></i><i style="background:var(--p3);height:58%"></i><i style="background:var(--p4);height:44%"></i></div>
    <div class="ab-body">
      <h2>Anota cada serie.<span>Supera la semana anterior.</span></h2>
      <ul>
        <li>Calentamiento antes de cada día</li>
        <li>Progresión semanal de reps, series y variantes</li>
        <li>Tu registro guardado en tu cuenta</li>
      </ul>
    </div>
  </aside>
  <section class="auth-form">
    <div class="eyebrow"><?= e($eyebrow) ?></div>
    <h1><?= e($titulo) ?></h1>
    <p class="mut"><?= e($sub) ?></p>
<?php
}
function auth_close(): void { ?>
  </section>
</main>
<script nonce="<?= csp_nonce() ?>">
document.querySelectorAll('[data-eye]').forEach(function(b){
  b.addEventListener('click',function(){var i=document.getElementById(b.dataset.eye);var h=i.type==='password';i.type=h?'text':'password';b.textContent=h?'Ocultar':'Ver';b.setAttribute('aria-pressed',h);});
});
var pw=document.getElementById('password'),m=document.getElementById('meter');
if(pw&&m&&pw.autocomplete==='new-password'){pw.addEventListener('input',function(){var v=pw.value,sc=0;if(v.length>=8)sc++;if(v.length>=12)sc++;if(/[A-Z]/.test(v)&&/[a-z]/.test(v))sc++;if(/\d/.test(v)&&/[^A-Za-z0-9]/.test(v))sc++;m.dataset.s=v?Math.max(1,sc):0;m.nextElementSibling.textContent=['','Débil','Aceptable','Buena','Fuerte'][v?Math.max(1,sc):0];});}
</script>
<?php }

/**
 * Última página de una sesión: borra lo que esta cuenta guardó en el navegador (menos el tema) y va al inicio.
 * Lo que OTRA cuenta dejó sin enviar en el mismo equipo se conserva: solo ella puede enviarlo.
 */
function pagina_salida(int $uid): void {
    header('Cache-Control: no-store'); header('Clear-Site-Data: "cache"');
    ?><!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Sesión cerrada</title><noscript><meta http-equiv="refresh" content="0;url=index.php"></noscript></head>
<body><p><a href="index.php">Sesión cerrada. Continuar</a></p>
<script nonce="<?= csp_nonce() ?>">(function(){var u='<?= $uid ?>';try{Object.keys(localStorage).forEach(function(k){if(!/^(rir|forja)-/.test(k)||k==='rir-theme')return;var m=k.match(/^rir-(pend|modpend|descartado|conflictos)-(.+)$/);if(m&&m[2]!==u)return;localStorage.removeItem(k);});localStorage.setItem('rir-salio',u+':'+Date.now());}catch(e){}try{sessionStorage.clear();}catch(e){}location.replace('index.php');})();</script>
</body></html>
<?php
}
