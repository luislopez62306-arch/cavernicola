-- Fase 7, para quien no tiene SSH: ejecutar en phpMyAdmin DESPUÉS de migracion-fase4.sql.
-- Con SSH: php bin/migrar.php
-- Solo añade tablas: no cambia ni borra nada de lo que ya hay.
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
