<?php
// Copia este archivo como config.php (en la misma carpeta) y llena tus datos.
// config.php NO se sube a git: contiene contraseñas.
return [
    // Base de datos MySQL de Hostinger (hPanel → Bases de datos → MySQL)
    'db_dsn'  => 'mysql:host=localhost;dbname=TU_BASE;charset=utf8mb4',
    'db_user' => 'TU_USUARIO',
    'db_pass' => 'TU_CONTRASEÑA',

    // Nombre de la app y dirección pública (sin barra final)
    'app_name' => 'Forja Hipertrofia',
    'app_url'  => 'https://tudominio.com',

    // Correo desde el que salen los enlaces de recuperación de contraseña
    'mail_from' => 'no-responder@tudominio.com',

    // Límite de rutinas generadas por mes en el plan gratis (0 = sin límite)
    'free_monthly_routines' => 3,

    // Coach IA (opcional). Déjalo vacío para usar solo el generador por reglas.
    // Crea la clave en https://platform.claude.com → API Keys.
    'anthropic_api_key' => '',
    'anthropic_model'   => 'claude-opus-5-5',
    // true = solo usuarios Pro pueden usar el coach IA
    'ia_solo_pro' => false,
];
