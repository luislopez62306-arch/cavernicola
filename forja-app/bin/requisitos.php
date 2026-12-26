<?php
// Comprueba si este servidor puede ejecutar la app, sin cambiar datos: php bin/requisitos.php
// Avisa de lo que falta. La versión de PHP de la consola puede no ser la de la web: míralo también en hPanel → Configuración de PHP.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$mal = 0; $avisos = 0;
$di = function (bool $ok, string $que, string $arreglo, bool $critico = true) use (&$mal, &$avisos): void {
    echo ($ok ? 'BIEN    ' : ($critico ? 'FALTA   ' : 'REVISAR ')) . $que . ($ok ? '' : ' → ' . $arreglo) . "\n";
    if (!$ok) { if ($critico) $mal++; else $avisos++; }
};
$di(PHP_VERSION_ID >= 80100, 'PHP ' . PHP_VERSION, 'hace falta PHP 8.1 o posterior');
foreach (['pdo' => 'base de datos', 'json' => 'datos', 'mbstring' => 'textos', 'sodium' => 'cifrado de copias y fotografías', 'openssl' => 'conexiones seguras', 'curl' => 'pagos, correo e IA', 'zlib' => 'copias comprimidas'] as $e => $para) $di(extension_loaded($e), "extensión $e ($para)", 'actívala en la configuración de PHP');
$di(extension_loaded('gd') && function_exists('imagecreatefromwebp'), 'extensión gd con JPEG, PNG y WebP (fotografías)', 'sin ella la app funciona, pero nadie puede subir fotos', false);
$di(extension_loaded('exif'), 'extensión exif (orientación de las fotografías)', 'sin ella algunas fotos pueden quedar giradas', false);
$di(is_file(__DIR__ . '/../vendor/autoload.php'), 'librerías de composer (coach IA)', 'ejecuta composer install --no-dev; sin ellas responde el coach por reglas', false);
if (!is_file(__DIR__ . '/../config.php')) { $di(false, 'config.php', 'copia config.example.php y rellénalo'); echo "\n$mal por resolver.\n"; exit(1); }
$c = require __DIR__ . '/../config.php';
$ensayo = ($c['entorno'] ?? '') === 'ensayo';
$di(!($ensayo && str_starts_with((string)($c['stripe_secret'] ?? ''), 'sk_live_')), $ensayo ? 'ensayo sin cobros reales' : 'entorno: producción', 'este ensayo tiene una clave de Stripe REAL: usa una sk_test_ o déjala vacía');
$di(preg_match('#^https://#', (string)($c['app_url'] ?? '')) === 1, 'app_url empieza por https://', 'pon la dirección pública con https; los correos y los pagos la usan', false);
$di(!str_contains(($c['db_dsn'] ?? '') . ($c['db_user'] ?? '') . ($c['app_url'] ?? ''), 'TU_') && !str_contains((string)($c['app_url'] ?? ''), 'tudominio'), 'config.php rellenado', 'quedan datos de ejemplo (TU_… o tudominio) por cambiar');
if (($c['registro'] ?? '') === 'invitacion') $di(array_filter((array)($c['codigos_invitacion'] ?? [])) !== [], 'código de invitación', 'la lista codigos_invitacion está vacía: nadie podrá crear una cuenta', false);
$motor = explode(':', (string)($c['db_dsn'] ?? ''))[0];
$di(in_array($motor, PDO::getAvailableDrivers(), true), "controlador de base de datos pdo_$motor", 'actívalo en la configuración de PHP');
try {
    require_once __DIR__ . '/../src/bootstrap.php'; require_once __DIR__ . '/../src/salud.php'; require_once __DIR__ . '/../src/fotos.php'; require_once __DIR__ . '/../src/copias.php';
    foreach (salud_comprobar() as $n => $r) $di($r['ok'], str_replace('_', ' ', $n), $r['detalle'], $r['critico']);
    $mb = foto_subida_max() / 1048576; $di($mb >= 12, 'subida de archivos: ' . round($mb, 1) . ' MB', 'sube upload_max_filesize y post_max_size a 16M; las fotos que el móvil no pueda reducir se rechazarán', false);
    $di(!copia_es_publica(dirname(copia_archivo_claves())) && !copia_es_publica(dirname(clave_archivo_fotos())), 'claves fuera de la web', 'define backup_key_file y fotos_key_file fuera de public_html');
} catch (Throwable $e) { $di(false, 'conexión con la base de datos', 'revisa db_dsn, db_user y db_pass (' . (new ReflectionClass($e))->getShortName() . ')'); }
echo "\n" . ($mal ? "$mal por resolver antes de abrir la app." : 'Se puede abrir la app.') . ($avisos ? " $avisos para revisar." : '') . "\n";
exit($mal ? 1 : 0);
