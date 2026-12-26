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

-- Panel, operaciones y planes
ALTER TABLE usuarios
  ADD COLUMN stripe_cancela INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN pago_fallido_ts INT UNSIGNED NOT NULL DEFAULT 0;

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
