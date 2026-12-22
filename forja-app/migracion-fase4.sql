-- Fase 4, para quien no tiene SSH: ejecutar en phpMyAdmin DESPUÉS de migracion-fase3.sql.
-- Con SSH: php bin/migrar.php
-- Certeza del consumo de IA y coste (millonésimas de la moneda de config.php)
ALTER TABLE ia_consumo ADD COLUMN certeza VARCHAR(12) NOT NULL DEFAULT '';
ALTER TABLE ia_consumo ADD COLUMN coste BIGINT NULL;
ALTER TABLE ia_consumo ADD COLUMN coste_reservado BIGINT NULL;
UPDATE ia_consumo SET certeza = CASE WHEN estado = 'fallida' THEN 'sin_cobro' WHEN estado = 'caducada' OR error = 'timeout' THEN 'desconocido' WHEN estado = 'reservada' THEN 'estimado' ELSE 'confirmado' END;

-- Medidas corporales: tabla propia. Las que estaban dentro del plan las mueve la app sola al usarlas.
CREATE TABLE IF NOT EXISTS mediciones (
  usuario_id INT UNSIGNED NOT NULL,
  fecha CHAR(10) NOT NULL,
  datos VARCHAR(200) NOT NULL,
  actualizado DATETIME NOT NULL,
  PRIMARY KEY (usuario_id, fecha),
  CONSTRAINT fk_med_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
