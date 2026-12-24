<?php
// Copia este archivo como config.php (en la misma carpeta) y llena tus datos.
// config.php NO se sube a git: contiene contraseñas.
return [
    // Base de datos MySQL de Hostinger (hPanel → Bases de datos → MySQL)
    'db_dsn'  => 'mysql:host=localhost;dbname=TU_BASE;charset=utf8mb4',
    'db_user' => 'TU_USUARIO',
    'db_pass' => 'TU_CONTRASEÑA',

    // 'produccion' o 'ensayo' (en ensayo solo se admiten claves de prueba de Stripe). Ver config.ensayo.example.php
    'entorno' => 'produccion',

    // Nombre de la app y dirección pública (sin barra final). app_url es obligatorio para los correos y los pagos.
    'app_name' => 'RIR Hipertrofia',
    'app_url'  => 'https://tudominio.com',

    // Quién puede crear una cuenta: 'abierto', 'invitacion' (hace falta uno de los códigos) o 'cerrado'
    'registro' => 'invitacion',
    'codigos_invitacion' => [],              // ej.: ['un-texto-largo-al-azar']. Con la lista vacía nadie puede registrarse
    'solo_adultos' => true,                  // pide confirmar 18 años o más al registrarse

    // Correo desde el que salen los enlaces de recuperación de contraseña
    'mail_from' => 'no-responder@tudominio.com',

    // Correo transaccional (recomendado). Crea la clave en https://resend.com y verifica tu dominio. Vacío = mail() de PHP.
    'resend_api_key' => '',

    // Confirmación del correo al registrarse (sin confirmar no se puede pagar ni usar el coach IA)
    'verificar_correo' => true,

    // Cobros con Stripe (opcional). Producto de suscripción mensual → copia el id del precio (price_...).
    'stripe_secret'         => '',   // sk_live_... (usa sk_test_... para probar)
    'stripe_price'          => '',   // price_...
    'stripe_webhook_secret' => '',   // whsec_... (Stripe → Developers → Webhooks)
    'pro_precio'            => '',   // texto libre del precio; o usa plan_pro_precio y moneda
    'plan_pro_precio'       => null,       // p. ej. 9.5 (null = «Precio por confirmar»). Debe coincidir con el precio de Stripe
    'plan_pro_periodo'      => 'mes',      // 'mes' o 'año'
    'moneda'                => 'USD',      // código de 3 letras que se muestra en los planes

    'stripe_gracia_dias' => 7,               // días de acceso mientras Stripe reintenta un cobro fallido
    'stripe_reembolso_quita_pro' => true,    // un reembolso total suspende Pro
    'stripe_cancelar_duplicadas' => true,    // cancela sola la suscripción repetida (el reembolso se hace a mano)

    'soporte_correo' => '',    // si lo pones, aparece «Avisar de un problema» al pie de cada página

    // Administración
    'alerta_correo' => '',     // a dónde avisar de errores, disputas, copias atrasadas... Vacío = solo quedan registrados
    'salud_token'   => '',     // 24+ caracteres al azar para ver el detalle en salud.php (cabecera X-Salud-Token)
    'admin_sesion_min' => 60,  // minutos sin usar el panel tras los que vuelve a pedir la contraseña
    'app_secret'    => '',     // 32+ caracteres al azar. Vacío = se genera uno en var/
    'backup_key_file' => '',   // vacío = ../claves-rir/backup.key, fuera de la web. Guarda una copia fuera del servidor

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

    // Control de consumo de la IA (se aplica en el servidor). `php bin/ia.php apagar` la corta al momento.
    'ia_activa'              => true,
    'ia_limite_dia'          => 30,        // consultas por persona y día (rutinas y chat)
    'ia_limite_mes'          => 300,       // consultas por persona y mes
    'ia_tokens_mes'          => 600000,    // tokens por persona y mes
    'ia_global_dia'          => 1000,      // consultas de toda la web por día
    'ia_global_tokens_mes'   => 20000000,  // tokens de toda la web por mes: es tu tope de gasto
    'ia_concurrentes'        => 1,         // consultas a la vez por persona
    'ia_concurrentes_global' => 5,         // a la vez en toda la web (cada una ocupa un proceso PHP)
    'ia_timeout'             => 90,        // segundos de espera al proveedor
    // Presupuesto en dinero (opcional). Las tarifas las pones tú, copiadas de la página de precios de tu proveedor:
    // precio por MILLÓN de tokens del modelo de arriba. La app no trae ningún precio.
    'ia_moneda'                  => 'USD',   // solo es la etiqueta que se muestra
    'ia_tarifas'                 => [],      // ej.: ['nombre-del-modelo' => ['entrada' => 0.0, 'salida' => 0.0]]
    'ia_presupuesto_usuario_mes' => null,    // null = sin tope en dinero; si pones uno, hace falta la tarifa
    'ia_presupuesto_global_mes'  => null,

    // Historial de entrenamientos por cuenta
    'entrenos_max'    => 50000,
    'entrenos_pagina' => 1000,

    // Medidas corporales por cuenta: al llegar al tope se avisa y no se borra nada
    'mediciones_max'    => 3660,
    'mediciones_pagina' => 500,

    // Módulos opcionales: registros por cuenta. Al llegar al tope se avisa y no se borra nada
    'nutricion_max' => 60000,
    // Fotografías de progreso: se guardan fuera de la web. Vacío = ../fotos-rir junto a public_html. Requiere la extensión GD de PHP.
    'fotos_dir' => '',
    'fotos_key_file' => '',    // vacío = ../claves-rir/fotos.key. Las fotos se guardan cifradas con esta clave
    'fotos_max' => 120,        // por cuenta
    'fotos_mb' => 60,          // espacio total por cuenta
    'foto_mb' => 12,           // tamaño máximo de cada archivo que se sube
    'descanso_max'  => 3660,
];
