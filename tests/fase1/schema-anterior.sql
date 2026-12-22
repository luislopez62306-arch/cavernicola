-- Ejecuta esto una vez en phpMyAdmin (hPanel → Bases de datos → phpMyAdmin → SQL)
CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  nombre VARCHAR(80) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  plan VARCHAR(10) NOT NULL DEFAULT 'free',       -- 'free' o 'pro'
  pro_hasta DATETIME NULL,                         -- fecha de fin de la suscripción
  stripe_customer VARCHAR(40) NULL,                -- id de cliente en Stripe
  stripe_sub VARCHAR(40) NULL,                     -- id de suscripción en Stripe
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
