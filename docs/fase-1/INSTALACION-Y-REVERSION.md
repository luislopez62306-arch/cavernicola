# Instalación, actualización y reversión

Nada de esto se ha ejecutado en tu hosting. No se ha desplegado nada.

## Instalación nueva
1. Crea la base en Hostinger y ejecuta `forja-app/schema.sql` en phpMyAdmin.
2. Sube `forja-app/`. Apunta el dominio a `public/`, o copia el contenido de `public/` a `public_html` y el resto un nivel arriba.
3. Copia `config.example.php` a `config.php` y rellena la base, `app_url` (con `https://`) y `mail_from`.
4. Comprueba que PHP pueda escribir en `forja-app/var/` (registros y sesiones).
5. SSL activo y "Forzar HTTPS" en hPanel.
6. Cron diario: `php /ruta/forja-app/bin/backup.php /home/USUARIO/backups-rir`.
7. Coach IA (opcional): `composer install --no-dev` y `anthropic_api_key`.

## Actualizar una instalación anterior
1. **Copia antes:** phpMyAdmin → Exportar (toda la base) y descarga la carpeta actual de la app.
2. Base de datos: por SSH `php bin/migrar.php` (repetible). Sin SSH: `migracion-fase1.sql` en phpMyAdmin, una sola vez
   (si la base es anterior a los pagos, primero `migracion-pagos.sql`).
3. Sube los archivos nuevos **después** de migrar. No sobrescribas `config.php` ni borres `var/`.
4. En `config.php`: pon `'ia_solo_pro' => true` si copiaste el ejemplo antiguo (decía `false` y dejaría la IA abierta a cuentas gratis);
   añade `'ia_max_por_dia' => 10`.
5. Stripe (si está activo): añade al webhook los eventos `customer.subscription.created` y `checkout.session.async_payment_succeeded`.
6. Todas las personas tendrán que volver a iniciar sesión una vez.

## Restaurar una copia
```bash
php bin/restore.php /ruta/forja-AAAA-MM-DD.json.gz --solo-comprobar   # verifica sin tocar nada
php bin/restore.php /ruta/forja-AAAA-MM-DD.json.gz --reemplazar       # sustituye los datos (todo o nada)
```
La base debe tener las tablas creadas. Prueba la restauración cada cierto tiempo sobre una base aparte.

## Recuperar el registro de una persona (tras un reinicio por error)
```bash
php bin/recuperar.php correo@ejemplo.com        # lista las copias
php bin/recuperar.php correo@ejemplo.com 12     # restaura la copia 12
```

## Reversión de la fase 1
- **Código:** vuelve al commit `e768fdd` (`git checkout e768fdd -- forja-app vercel-site tools tests`) o sube el contenido de `forja-antes-fase-1.zip`
  (sin pisar `config.php`).
- **Base de datos:** no hace falta tocarla; las columnas y tablas nuevas se pueden quedar. Probado: el código anterior pasa sus 14 pruebas
  sobre el esquema nuevo (`evidencias/06-reversion.txt`). Si quieres los datos de antes, restaura el export de phpMyAdmin.
- **Ojo:** el código anterior no lee lo que un teléfono tenga pendiente de enviar. Revierte cuando la gente ya haya sincronizado.
