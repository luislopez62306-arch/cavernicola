<?php
declare(strict_types=1);

function page_start(string $title, ?array $user = null, array $links = []): void {
    $name = e(cfg('app_name', 'Forja Hipertrofia'));
    ?><!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title><?= e($title) ?> · <?= $name ?></title>
<meta name="description" content="Rutinas de hipertrofia de 6 semanas con calentamiento, registro de cada serie y progresión semanal.">
<meta property="og:title" content="<?= $name ?>"><meta property="og:description" content="Seis semanas. Cada serie cuenta.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230B0B0C'/%3E%3Cg fill='%23E3AE2B'%3E%3Crect x='3' y='11' width='3' height='10' rx='1'/%3E%3Crect x='7' y='8' width='4' height='16' rx='1'/%3E%3Crect x='11' y='15' width='10' height='2'/%3E%3Crect x='21' y='8' width='4' height='16' rx='1'/%3E%3Crect x='26' y='11' width='3' height='10' rx='1'/%3E%3C/g%3E%3C/svg%3E">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#0B0B0C">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Forja">
<link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800;900&family=Hanken+Grotesk:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&display=swap">
<link rel="stylesheet" href="assets/style.css?v=7">
</head>
<body>
<a class="skip" href="#main">Saltar al contenido</a>
<nav class="nav" aria-label="Principal">
  <div class="wrap">
    <a class="brand" href="<?= $user ? 'app.php' : 'index.php' ?>"><svg width="30" height="22" viewBox="0 0 30 22" fill="currentColor" aria-hidden="true"><rect x="0" y="6" width="4" height="10" rx="1"/><rect x="5" y="2" width="4" height="18" rx="1"/><rect x="9" y="10" width="12" height="2"/><rect x="21" y="2" width="4" height="18" rx="1"/><rect x="26" y="6" width="4" height="10" rx="1"/></svg><span>FORJA<b>·</b>HIPERTROFIA</span></a>
    <ul>
      <?php foreach ($links as $href => $label): ?>
        <li><a href="<?= e($href) ?>"><?= e($label) ?></a></li>
      <?php endforeach; ?>
      <?php if ($user): ?>
        <li><a href="app.php">Mi plan</a></li>
        <li><a href="app.php#perfil">Cuestionario</a></li><li><a href="generador.php">Coach IA</a></li>
        <li><a href="cuenta.php">Cuenta</a></li>
        <li><a href="salir.php">Salir</a></li>
      <?php else: ?>
        <li><a href="entrar.php">Entrar</a></li>
        <li><a class="cta-link" href="registro.php">Crear cuenta</a></li>
      <?php endif; ?>
    </ul>
  </div>
</nav>
<?php
}

function page_end(): void {
    ?>
<footer><div class="wrap"><span><?= e(cfg('app_name', 'Forja Hipertrofia')) ?></span><span><a href="terminos.php">Términos</a> · <a href="privacidad.php">Privacidad</a></span><span>Este plan no sustituye la valoración de un profesional de la salud. Ante dolor agudo, detén el ejercicio.</span></div></footer>
</body>
</html>
<?php
}

/** Pinta una rutina (de reglas o IA). Todo el texto pasa por e(). */
function render_rutina(array $r): void {
    ?>
    <div class="panel gen-meta">
      <div class="eyebrow">Rutina</div>
      <h3 style="font-size:34px"><?= e($r['nombre'] ?? 'Rutina') ?></h3>
      <p class="mut"><?= e($r['resumen'] ?? '') ?></p>
    </div>
    <?php foreach (($r['dias'] ?? []) as $i => $d): ?>
      <div class="panel gday">
        <h3>Día <?= $i + 1 ?> · <?= e($d['nombre'] ?? '') ?></h3>
        <div class="tbl"><table>
          <tr><th>#</th><th>EJERCICIO</th><th>MÚSCULO</th><th>SERIES×REPS</th><th>RIR</th><th>TEMPO</th><th>DESCANSO</th></tr>
          <?php foreach (($d['ejercicios'] ?? []) as $k => $x): ?>
            <tr>
              <td class="num"><?= $k + 1 ?></td>
              <td class="ex-c"><b><?= e($x['nombre'] ?? '') ?></b><small><?= e($x['tecnica'] ?? '') ?></small><small>Alternativa: <?= e($x['alternativa'] ?? '') ?></small></td>
              <td><?= e($x['musculo'] ?? '') ?></td>
              <td class="num"><?= e(($x['series'] ?? '') . ' × ' . ($x['reps'] ?? '')) ?></td>
              <td class="num"><?= e($x['rir'] ?? '') ?></td>
              <td class="num"><?= e($x['tempo'] ?? '') ?></td>
              <td><?= e($x['descanso'] ?? '') ?></td>
            </tr>
          <?php endforeach; ?>
        </table></div>
        <?php if (!empty($d['finisher'])): ?><div class="fin" style="margin-top:12px"><b>FINISHER</b><?= e($d['finisher']) ?></div><?php endif; ?>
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
    <div class="ghost">FORJA</div>
    <div class="ab-body">
      <div class="eyebrow">6 semanas · método</div>
      <h2>Cada serie<br><span>cuenta.</span></h2>
      <ul>
        <li>Calentamiento antes de cada día</li>
        <li>Progresión semanal: reps, series y variantes</li>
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
<script>
document.querySelectorAll('[data-eye]').forEach(function(b){
  b.addEventListener('click',function(){var i=document.getElementById(b.dataset.eye);var h=i.type==='password';i.type=h?'text':'password';b.textContent=h?'Ocultar':'Ver';b.setAttribute('aria-pressed',h);});
});
var pw=document.getElementById('password'),m=document.getElementById('meter');
if(pw&&m&&pw.autocomplete==='new-password'){pw.addEventListener('input',function(){var v=pw.value,sc=0;if(v.length>=8)sc++;if(v.length>=12)sc++;if(/[A-Z]/.test(v)&&/[a-z]/.test(v))sc++;if(/\d/.test(v)&&/[^A-Za-z0-9]/.test(v))sc++;m.dataset.s=v?Math.max(1,sc):0;m.nextElementSibling.textContent=['','Débil','Aceptable','Buena','Fuerte'][v?Math.max(1,sc):0];});}
</script>
<?php }
