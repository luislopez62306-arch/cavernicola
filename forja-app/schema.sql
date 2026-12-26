-- Instalación NUEVA: ejecuta esto una vez en phpMyAdmin (hPanel → Bases de datos → phpMyAdmin → SQL).
-- Si ya tenías la base de una versión anterior NO ejecutes esto: usa `php bin/migrar.php` o migracion-fase1.sql.
CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  nombre VARCHAR(80) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  plan VARCHAR(10) NOT NULL DEFAULT 'free',       -- 'free' o 'pro'
  pro_hasta DATETIME NULL,                         -- fecha de fin de la suscripción
  stripe_customer VARCHAR(40) NULL,                -- id de cliente en Stripe
  stripe_sub VARCHAR(40) NULL,                     -- id de suscripción en Stripe
  stripe_estado VARCHAR(20) NULL,                  -- último estado conocido de la suscripción
  stripe_ts INT UNSIGNED NOT NULL DEFAULT 0,       -- fecha del último evento aplicado (ignora eventos atrasados)
  gen INT UNSIGNED NOT NULL DEFAULT 0,             -- sube al reiniciar el registro (rechaza escrituras antiguas)
  email_estado VARCHAR(12) NOT NULL DEFAULT 'previo', -- 'pendiente', 'verificado' o 'previo' (anterior a la verificación)
  verificado_en DATETIME NULL,
  pro_bloqueo VARCHAR(12) NULL,                    -- 'reembolso' o 'disputa': suspende Pro
  pro_bloqueo_ts INT UNSIGNED NOT NULL DEFAULT 0,
  ultimo_pago_ts INT UNSIGNED NOT NULL DEFAULT 0,
  checkout_id VARCHAR(120) NULL,                   -- sesión de pago abierta (se reutiliza)
  checkout_url TEXT NULL,
  checkout_expira INT UNSIGNED NOT NULL DEFAULT 0,
  checkout_n INT UNSIGNED NOT NULL DEFAULT 0,
  stripe_cancela INT UNSIGNED NOT NULL DEFAULT 0,     -- fin programado de la suscripción (0 = se renueva)
  pago_fallido_ts INT UNSIGNED NOT NULL DEFAULT 0,    -- último cobro fallido sin resolver
  INDEX idx_usu_customer (stripe_customer),
  INDEX idx_usu_sub (stripe_sub),
  creado DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS progreso (
  usuario_id INT UNSIGNED NOT NULL,
  semana TINYINT UNSIGNED NOT NULL,
  datos MEDIUMTEXT NOT NULL,                       -- JSON con kg, reps y series hechas
  actualizado DATETIME NOT NULL,
  PRIMARY KEY (usuario_id, semana),
  CONSTRAINT fk_prog_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Copia del registro antes de cada reinicio (nuevo bloque, otra rutina, importación)
CREATE TABLE IF NOT EXISTS progreso_historial (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  gen INT UNSIGNED NOT NULL,
  motivo VARCHAR(20) NOT NULL,
  datos MEDIUMTEXT NOT NULL,
  creado DATETIME NOT NULL,
  INDEX idx_hist_usuario (usuario_id, id),
  CONSTRAINT fk_hist_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rutinas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  origen VARCHAR(10) NOT NULL,                     -- 'reglas' o 'ia'
  parametros TEXT NOT NULL,
  datos MEDIUMTEXT NOT NULL,                       -- JSON de la rutina
  creado DATETIME NOT NULL,
  INDEX idx_rut_usuario (usuario_id, creado),
  CONSTRAINT fk_rut_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reset_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expira DATETIME NOT NULL,
  usado TINYINT(1) NOT NULL DEFAULT 0,
  INDEX idx_reset_hash (token_hash),
  CONSTRAINT fk_reset_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Límite de intentos (la clave es un hash: no guarda correos ni IP en claro)
CREATE TABLE IF NOT EXISTS intentos (
  clave CHAR(64) NOT NULL PRIMARY KEY,
  n INT UNSIGNED NOT NULL,
  expira INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Eventos de Stripe ya procesados (evita aplicarlos dos veces)
CREATE TABLE IF NOT EXISTS stripe_eventos (
  id VARCHAR(190) NOT NULL PRIMARY KEY,
  tipo VARCHAR(60) NOT NULL,
  creado INT UNSIGNED NOT NULL,
  recibido DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Historial de consentimientos (nunca se sobrescribe: vale la última fila de cada tipo)
CREATE TABLE IF NOT EXISTS consentimientos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  version VARCHAR(10) NOT NULL,
  otorgado TINYINT UNSIGNED NOT NULL,
  creado DATETIME NOT NULL,
  INDEX idx_cons_usuario (usuario_id, tipo, id),
  CONSTRAINT fk_cons_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS verif_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expira DATETIME NOT NULL,
  usado TINYINT UNSIGNED NOT NULL DEFAULT 0,
  INDEX idx_verif_hash (token_hash),
  CONSTRAINT fk_verif_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Alertas para quien administra (sin datos personales)
CREATE TABLE IF NOT EXISTS alertas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL,
  clave VARCHAR(80) NOT NULL DEFAULT '',
  detalle VARCHAR(400) NOT NULL,
  veces INT UNSIGNED NOT NULL DEFAULT 1,
  primera DATETIME NOT NULL,
  ultima DATETIME NOT NULL,
  avisada INT UNSIGNED NOT NULL DEFAULT 0,
  resuelta DATETIME NULL,
  CONSTRAINT uq_alerta UNIQUE (codigo, clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sistema (
  clave VARCHAR(40) NOT NULL PRIMARY KEY,
  valor VARCHAR(190) NOT NULL,
  actualizado DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS stripe_disputas (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  estado VARCHAR(30) NOT NULL,
  creado INT UNSIGNED NOT NULL,
  CONSTRAINT fk_disp_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS stripe_duplicadas (
  sub VARCHAR(80) NOT NULL PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  estado VARCHAR(12) NOT NULL,                     -- 'pendiente', 'resuelta' o 'revisar'
  creado DATETIME NOT NULL,
  CONSTRAINT fk_dup_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Historial por ejercicio: sobrevive a reinicios, bloques nuevos y cambios de rutina
CREATE TABLE IF NOT EXISTS entrenos (
  usuario_id INT UNSIGNED NOT NULL,
  clave VARCHAR(80) NOT NULL,
  datos TEXT NOT NULL,
  actualizado DATETIME NOT NULL,
  PRIMARY KEY (usuario_id, clave),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Registro y reservas de consumo de la IA (una fila por consulta)
CREATE TABLE IF NOT EXISTS ia_consumo (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  clave VARCHAR(80) NOT NULL,                      -- del envío: no cobrar dos veces lo mismo
  tipo VARCHAR(12) NOT NULL,
  huella CHAR(64) NOT NULL,
  estado VARCHAR(10) NOT NULL,                     -- 'reservada', 'hecha', 'fallida', 'rechazada' o 'caducada'
  modelo VARCHAR(60) NOT NULL DEFAULT '',
  tokens_entrada INT UNSIGNED NOT NULL DEFAULT 0,
  tokens_salida INT UNSIGNED NOT NULL DEFAULT 0,
  tokens_reservados INT UNSIGNED NOT NULL DEFAULT 0,
  error VARCHAR(40) NOT NULL DEFAULT '',
  respuesta MEDIUMTEXT NULL,                       -- se borra a las 24 h
  creado INT UNSIGNED NOT NULL,
  expira INT UNSIGNED NOT NULL DEFAULT 0,
  certeza VARCHAR(12) NOT NULL DEFAULT '',         -- 'estimado', 'confirmado', 'desconocido' o 'sin_cobro'
  coste BIGINT NULL,                               -- millonésimas de la moneda; NULL si no había tarifa
  coste_reservado BIGINT NULL,
  CONSTRAINT uq_ia_clave UNIQUE (usuario_id, clave),
  INDEX idx_ia_creado (creado),
  CONSTRAINT fk_ia_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Coach: conversación (con tope), memoria editable, propuestas pendientes de confirmar y preferencias
CREATE TABLE IF NOT EXISTS coach_mensajes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  clave VARCHAR(80) NOT NULL,
  rol VARCHAR(8) NOT NULL,                         -- 'usuario' o 'coach'
  texto TEXT NOT NULL,
  fuente VARCHAR(6) NOT NULL DEFAULT '',           -- 'ia' o 'reglas'
  datos MEDIUMTEXT NULL,
  creado DATETIME NOT NULL,
  CONSTRAINT uq_coach_envio UNIQUE (usuario_id, clave, rol),
  CONSTRAINT fk_cmsg_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS coach_memoria (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  texto VARCHAR(300) NOT NULL,
  creado DATETIME NOT NULL,
  CONSTRAINT fk_cmem_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS coach_propuestas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  mensaje_id INT UNSIGNED NOT NULL,
  datos TEXT NOT NULL,
  estado VARCHAR(10) NOT NULL,                     -- 'pendiente', 'aceptada' o 'rechazada'
  creado DATETIME NOT NULL,
  CONSTRAINT fk_cpro_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS coach_perfil (
  usuario_id INT UNSIGNED NOT NULL PRIMARY KEY,
  datos TEXT NOT NULL,
  CONSTRAINT fk_cper_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Medidas corporales (fase 4): una fila por día
CREATE TABLE IF NOT EXISTS mediciones (
  usuario_id INT UNSIGNED NOT NULL,
  fecha CHAR(10) NOT NULL,
  datos VARCHAR(200) NOT NULL,
  actualizado DATETIME NOT NULL,
  PRIMARY KEY (usuario_id, fecha),
  CONSTRAINT fk_med_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Administración, operaciones y cobros (fase 5)
CREATE TABLE IF NOT EXISTS admins (
  usuario_id INT UNSIGNED NOT NULL PRIMARY KEY,
  creado DATETIME NOT NULL,
  CONSTRAINT fk_adm_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS admin_auditoria (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id INT UNSIGNED NULL,
  accion VARCHAR(40) NOT NULL,
  objetivo VARCHAR(80) NOT NULL DEFAULT '',
  detalle VARCHAR(200) NOT NULL DEFAULT '',
  creado DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS actividad (
  usuario_id INT UNSIGNED NOT NULL,
  dia CHAR(10) NOT NULL,
  PRIMARY KEY (usuario_id, dia),
  CONSTRAINT fk_act_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pagos (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  tipo VARCHAR(10) NOT NULL,
  usuario_id INT UNSIGNED NULL,
  importe BIGINT NOT NULL,
  moneda VARCHAR(3) NOT NULL,
  creado INT UNSIGNED NOT NULL,
  CONSTRAINT fk_pag_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cuotas (
  usuario_id INT UNSIGNED NOT NULL PRIMARY KEY,
  ia_dia INT UNSIGNED NULL,
  ia_mes INT UNSIGNED NULL,
  actualizado DATETIME NOT NULL,
  CONSTRAINT fk_cuo_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS incidencias (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(120) NOT NULL,
  severidad VARCHAR(8) NOT NULL,
  estado VARCHAR(8) NOT NULL,
  notas TEXT NOT NULL,
  creada DATETIME NOT NULL,
  actualizada DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Módulos opcionales (fase 7): alimentación y descanso, una fila por dato. La clave se compara byte a byte (rangos por fecha).
CREATE TABLE IF NOT EXISTS registros (
  usuario_id INT UNSIGNED NOT NULL,
  modulo VARCHAR(8) NOT NULL,
  clave VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  datos TEXT NOT NULL,
  actualizado DATETIME NOT NULL,
  PRIMARY KEY (usuario_id, modulo, clave),
  CONSTRAINT fk_reg_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Fotografías de progreso (fase 7): aquí solo la ficha; el archivo está fuera de la web (src/fotos.php)
CREATE TABLE IF NOT EXISTS fotos (
  id CHAR(32) NOT NULL PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  fecha CHAR(10) NOT NULL,
  vista VARCHAR(8) NOT NULL,
  bytes INT UNSIGNED NOT NULL,
  ancho INT UNSIGNED NOT NULL,
  alto INT UNSIGNED NOT NULL,
  huella CHAR(64) NOT NULL,
  creado DATETIME NOT NULL,
  INDEX idx_foto_usuario (usuario_id, fecha),
  CONSTRAINT fk_foto_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
