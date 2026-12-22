<?php
// Copia este archivo como config.php (en la misma carpeta) y llena tus datos.
// config.php NO se sube a git: contiene contraseñas.
return [
    // Base de datos MySQL de Hostinger (hPanel → Bases de datos → MySQL)
    'db_dsn'  => 'mysql:host=localhost;dbname=TU_BASE;charset=utf8mb4',
    'db_user' => 'TU_USUARIO',
    'db_pass' => 'TU_CONTRASEÑA',

    // Nombre de la app y dirección pública (sin barra final). app_url es obligatorio para los correos y los pagos.
    'app_name' => 'RIR Hipertrofia',
    'app_url'  => 'https://tudominio.com',

    // Correo desde el que salen los enlaces de recuperación de contraseña
    'mail_from' => 'no-responder@tudominio.com',

    // Correo transaccional (recomendado). Crea la clave en https://resend.com y verifica tu dominio. Vacío = mail() de PHP.
    'resend_api_key' => '',

    // Cobros con Stripe (opcional). Producto de suscripción mensual → copia el id del precio (price_...).
    'stripe_secret'         => '',   // sk_live_... (usa sk_test_... para probar)
    'stripe_price'          => '',   // price_...
    'stripe_webhook_secret' => '',
    'pro_precio'            => '4,99 € al mes',   // texto que se muestra en Precios (debe coincidir con tu precio en Stripe)   // whsec_... (Stripe → Developers → Webhooks)

    // Límite de rutinas generadas por mes en el plan gratis (0 = sin límite)
    'free_monthly_routines' => 3,

    // Coach IA (opcional). Déjalo vacío para usar solo el generador por reglas.
    // Crea la clave en https://platform.claude.com → API Keys.
    'anthropic_api_key' => '',
    'anthropic_model'   => 'claude-opus-5-5',
    // true = solo usuarios Pro pueden usar el coach IA (recomendado: cada rutina tiene un coste)
    'ia_solo_pro' => true,
    // Máximo de rutinas con IA por usuario y día
    'ia_max_por_dia' => 10,
];
