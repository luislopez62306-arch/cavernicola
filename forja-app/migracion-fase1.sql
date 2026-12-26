-- Actualiza una base creada con una versión anterior. Ejecuta UNA sola vez en phpMyAdmin → SQL.
-- Haz antes una copia (phpMyAdmin → Exportar). Con SSH es preferible `php bin/migrar.php` (se puede repetir).
-- Si tu base es anterior a los pagos, ejecuta primero migracion-pagos.sql.
ALTER TABLE usuarios
  ADD COLUMN stripe_estado VARCHAR(20) NULL,
  ADD COLUMN stripe_ts INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN gen INT UNSIGNED NOT NULL DEFAULT 0,
  ADD INDEX idx_usu_customer (stripe_customer),
  ADD INDEX idx_usu_sub (stripe_sub);

CREATE TABLE IF NOT EXISTS progreso_historial (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, gen INT UNSIGNED NOT NULL,
  motivo VARCHAR(20) NOT NULL, datos MEDIUMTEXT NOT NULL, creado DATETIME NOT NULL,
  INDEX idx_hist_usuario (usuario_id, id),
  CONSTRAINT fk_hist_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS intentos (clave CHAR(64) NOT NULL PRIMARY KEY, n INT UNSIGNED NOT NULL, expira INT UNSIGNED NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS stripe_eventos (id VARCHAR(190) NOT NULL PRIMARY KEY, tipo VARCHAR(60) NOT NULL, creado INT UNSIGNED NOT NULL, recibido DATETIME NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
