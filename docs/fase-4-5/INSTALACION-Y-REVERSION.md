# Fases 4 y 5 · Actualizar y revertir

Nada de esto se ha ejecutado en un hosting real. No se ha desplegado nada.

## Actualizar desde la fase 3
1. **Copia antes**, con la app actual: exporta la base (phpMyAdmin → Exportar), `php bin/backup.php /home/USUARIO/backups-rir`
   y descarga la carpeta de la app.
2. **Migra antes de subir el código.** Por SSH, desde los archivos nuevos en una carpeta aparte con tu `config.php`:
   `php bin/migrar.php` (se puede repetir). Sin SSH: `migracion-fase4.sql` en phpMyAdmin, una sola vez.
3. Sube el código, incluidas `data/`, `public/assets/fonts/` y `composer.json`/`composer.lock`. No sobrescribas
   `config.php` ni borres `var/` ni `claves-rir/`. Ejecuta `composer install --no-dev`.
4. `config.php`: añade si quieres `plan_pro_precio`, `moneda`, `ia_tarifas` y los presupuestos (ver
   `config.example.php`). Si tenías `pro_precio` con texto, se sigue mostrando.
5. Stripe: añade `invoice.payment_failed` al webhook.
6. Da el permiso de administración: `php bin/admin.php conceder tu@correo`.
7. Comprueba: entra, marca una serie, abre «Cuenta» y `admin.php?s=sistema`.

## Versiones
Caché `forja-v19`, archivos `?v=22`: los móviles descargan la versión nueva solos.

## Reversión a la fase 3
1. `php bin/mediciones.php a-plan` (con el código nuevo): devuelve al plan las 150 medidas más recientes de cada
   cuenta. La fase 3 no lee la tabla `mediciones`.
2. Código: `git checkout respaldo-antes-fase-4 -- forja-app vercel-site tools tests package.json .github`, borra los
   archivos nuevos que queden (ver `ARCHIVOS-MODIFICADOS.md`) o sube tu copia previa, sin pisar `config.php`.
   Sube `V` en `public/sw.js` (p. ej. `forja-v20`) para que los móviles cambien.
3. Base: no hace falta tocarla; la fase 3 ignora las tablas y columnas nuevas (`evidencias/reversion.txt`).
4. Al volver atrás: se pierde el panel; las cancelaciones programadas siguen en Stripe pero la app no las
   muestra; los ajustes nuevos (metas, recordatorio) quedan guardados sin usarse; la fase 3 **no puede restaurar
   copias hechas con esta versión** (`evidencias/copias-entre-versiones.txt`). Conserva el export de phpMyAdmin.
