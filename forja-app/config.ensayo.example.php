<?php
// Configuración para el ENSAYO (un subdominio aparte, con su propia base). Copia este archivo como config.php y llena los datos.
// Parte de lo mismo que producción y solo cambia lo necesario para que nadie pague, nadie entre sin invitación y no se gaste en IA.
$base = require __DIR__ . '/config.example.php';
return array_merge($base, [
    'db_dsn'  => 'mysql:host=localhost;dbname=TU_BASE_DE_ENSAYO;charset=utf8mb4',   // nunca la de producción
    'db_user' => 'TU_USUARIO_DE_ENSAYO',
    'db_pass' => 'TU_CONTRASEÑA',
    'app_name' => 'RIR Hipertrofia (ensayo)',
    'app_url'  => 'https://ensayo.tudominio.com',
    'mail_from' => 'no-responder@tudominio.com',

    'registro' => 'invitacion',
    'codigos_invitacion' => [],              // pon al menos uno: php -r "echo bin2hex(random_bytes(12));"
    'solo_adultos' => true,

    // Carpetas propias: si el ensayo y producción comparten servidor, no deben compartir claves ni fotos
    'backup_key_file' => '',                 // ej.: '/home/USUARIO/ensayo-claves/backup.key'
    'fotos_key_file'  => '',                 // ej.: '/home/USUARIO/ensayo-claves/fotos.key'
    'fotos_dir'       => '',                 // ej.: '/home/USUARIO/ensayo-fotos'

    // Pagos: vacío, o claves de PRUEBA (sk_test_). Con una clave real, el ensayo deja los cobros apagados.
    'stripe_secret' => '', 'stripe_price' => '', 'stripe_webhook_secret' => '',
    // IA: vacía hasta la parte B del ensayo. Con clave, topes muy bajos.
    'anthropic_api_key' => '',
    'ia_limite_dia' => 5, 'ia_limite_mes' => 60, 'ia_global_dia' => 50, 'ia_global_tokens_mes' => 1000000,
    'ia_solo_pro' => false,
    'entorno' => 'ensayo',
]);
