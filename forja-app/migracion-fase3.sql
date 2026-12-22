-- Fase 3, para quien no tiene SSH: ejecutar en phpMyAdmin DESPUÉS de migracion-fase2a.sql.
-- Con SSH: php bin/migrar.php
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
  CONSTRAINT uq_ia_clave UNIQUE (usuario_id, clave),
  INDEX idx_ia_creado (creado),
  CONSTRAINT fk_ia_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
