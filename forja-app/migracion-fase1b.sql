-- Fase 1B, para quien no tiene SSH: ejecutar UNA sola vez en phpMyAdmin, DESPUÉS de migracion-fase1.sql.
-- Con SSH es mejor `php bin/migrar.php` (repetible). Haz un export de la base antes.
ALTER TABLE usuarios
  ADD COLUMN email_estado VARCHAR(12) NOT NULL DEFAULT 'previo',
  ADD COLUMN verificado_en DATETIME NULL,
  ADD COLUMN pro_bloqueo VARCHAR(12) NULL,
  ADD COLUMN pro_bloqueo_ts INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN ultimo_pago_ts INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN checkout_id VARCHAR(120) NULL,
  ADD COLUMN checkout_url TEXT NULL,
  ADD COLUMN checkout_expira INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN checkout_n INT UNSIGNED NOT NULL DEFAULT 0;

-- Un Pro de Stripe no puede quedarse sin fecha de fin (los Pro puestos a mano no se tocan)
UPDATE usuarios SET pro_hasta = DATE_ADD(NOW(), INTERVAL 3 DAY)
 WHERE plan = 'pro' AND pro_hasta IS NULL AND stripe_sub IS NOT NULL AND stripe_sub <> '';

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
