-- Solo si ya tenías la base creada ANTES de añadir pagos. Ejecuta en phpMyAdmin una vez.
ALTER TABLE usuarios ADD COLUMN stripe_customer VARCHAR(40) NULL, ADD COLUMN stripe_sub VARCHAR(40) NULL;
