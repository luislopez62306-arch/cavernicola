-- Fase 2A, para quien no tiene SSH: ejecutar en phpMyAdmin DESPUÉS de migracion-fase1b.sql.
-- Con SSH es mejor `php bin/migrar.php`, que además termina de borrar textos que la versión 1B dejó en rutinas
-- cuyos datos de salud se pidió borrar (eso no se puede hacer con SQL). Haz un export de la base antes.
-- Historial por ejercicio: sobrevive a reinicios, bloques nuevos y cambios de rutina
CREATE TABLE IF NOT EXISTS entrenos (
  usuario_id INT UNSIGNED NOT NULL,
  clave VARCHAR(80) NOT NULL,
  datos TEXT NOT NULL,
  actualizado DATETIME NOT NULL,
  PRIMARY KEY (usuario_id, clave),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
