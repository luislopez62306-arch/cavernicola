-- Fase 4, para quien no tiene SSH: ejecutar en phpMyAdmin DESPUÉS de migracion-fase3.sql.
-- Con SSH: php bin/migrar.php
-- Certeza del consumo de IA y coste (millonésimas de la moneda de config.php)
ALTER TABLE ia_consumo ADD COLUMN certeza VARCHAR(12) NOT NULL DEFAULT '';
ALTER TABLE ia_consumo ADD COLUMN coste BIGINT NULL;
ALTER TABLE ia_consumo ADD COLUMN coste_reservado BIGINT NULL;
UPDATE ia_consumo SET certeza = CASE WHEN estado = 'fallida' THEN 'sin_cobro' WHEN estado = 'caducada' OR error = 'timeout' THEN 'desconocido' WHEN estado = 'reservada' THEN 'estimado' ELSE 'confirmado' END;
