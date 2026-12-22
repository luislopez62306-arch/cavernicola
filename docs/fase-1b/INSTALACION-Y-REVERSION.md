# Fase 1B · Actualizar y revertir

Nada de esto se ha ejecutado en un hosting real. No se ha desplegado nada.

## Actualizar desde la fase 1
1. **Antes:** exporta la base entera (phpMyAdmin → Exportar), haz una copia con el código actual
   (`php bin/backup.php /home/USUARIO/backups-rir`) y descarga la carpeta actual de la app.
2. **Migra la base antes de subir el código:** por SSH, con los archivos nuevos en una carpeta aparte y tu `config.php`,
   `php bin/migrar.php` (se puede repetir). Sin SSH: `migracion-fase1b.sql` en phpMyAdmin, una sola vez.
3. Sube el código. No sobrescribas `config.php` ni borres `var/` ni `claves-rir/`.
4. Añade a `config.php` (ver `config.example.php`): `verificar_correo`, `alerta_correo`, `salud_token`, `app_secret`.
   `app_url` debe ser la dirección `https://` definitiva.
5. Haz una copia: `php bin/backup.php /home/USUARIO/backups-rir`. La primera vez crea la clave de cifrado.
   **Descarga `claves-rir/backup.key` y guárdala fuera del servidor**; después `php bin/clave.php confirmar`.
   Sin esa clave las copias no se pueden leer.
6. (Opcional) cifra las copias antiguas: `php bin/backup.php /home/USUARIO/backups-rir --cifrar-antiguas`.
7. Stripe (si está activo): añade al webhook `invoice.paid`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`.
8. Tareas programadas (hPanel → Cron):
   | Cada | Orden |
   |---|---|
   | día | `php /ruta/forja-app/bin/backup.php /home/USUARIO/backups-rir` |
   | 6 horas | `php /ruta/forja-app/bin/reconciliar.php` |
   | hora | `php /ruta/forja-app/bin/vigilar.php` |
9. Comprueba: `php bin/vigilar.php` y `https://TUDOMINIO/salud.php` (responde `{"estado":"ok"}`).

## Qué notará quien ya usa la app
- Las medidas corporales ya guardadas **no se ven hasta que la persona autorice** su uso en Cuenta. No se borran.
- Las cuentas anteriores no tienen que confirmar el correo.
- Al cerrar sesión se borra lo local de su cuenta (con aviso previo si quedaba algo sin enviar).

## Restaurar una copia
```bash
php bin/restore.php /ruta/forja-AAAA-MM-DD.json.gz.enc --solo-comprobar            # verifica sin tocar nada
php bin/restore.php /ruta/forja-AAAA-MM-DD.json.gz.enc --reemplazar                # sustituye los datos (todo o nada)
php bin/restore.php /ruta/copia --clave /ruta/backup.key --reemplazar              # clave guardada en otro sitio
```
Las copias `.json.gz` anteriores (sin cifrar) se siguen restaurando igual.
Los `pro_hasta` vacíos de suscripciones de Stripe reciben 3 días provisionales: ejecuta después `php bin/reconciliar.php`.

## Claves
`php bin/clave.php estado | confirmar | rotar`. Al rotar se conservan las claves anteriores en el archivo para abrir
copias viejas: vuelve a guardar el archivo fuera del servidor.

## Reversión de la fase 1B
- **Código:** vuelve al commit `65c18c6` (`git checkout 65c18c6 -- forja-app vercel-site tools tests package.json`) o sube el
  contenido de la copia previa (sin pisar `config.php`).
- **Base de datos:** no hace falta tocarla; las columnas y tablas nuevas se pueden quedar (ver la evidencia de reversión).
- **Se pierde al volver atrás** (el código anterior no lo conoce):
  - No sabe leer las copias cifradas: restáuralas con el código 1B o conserva un export de phpMyAdmin.
  - Ignora las suspensiones por reembolso o disputa y el consentimiento de salud (vuelve a mostrar las medidas).
  - Deja de exigir la confirmación del correo.
  - No procesa los eventos nuevos de Stripe: quítalos del webhook o ignóralos.
- Si las versiones de caché bajan, sube `V` en `public/sw.js` para que los móviles descarguen los archivos restaurados.

## Avisos y suspensiones
```bash
php bin/alertas.php                      # alertas abiertas
php bin/alertas.php resolver 12
php bin/pro.php ver correo@ejemplo.com           # estado de pagos de una cuenta
php bin/pro.php desbloquear correo@ejemplo.com   # tras revisarlo en Stripe
```
