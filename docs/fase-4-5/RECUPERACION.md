# Procedimientos de recuperación

Antes de tocar nada: abre una incidencia en el panel (o anota hora y síntoma) y haz una copia del estado actual,
aunque esté mal.

## La web no carga o da error 500
1. `php bin/vigilar.php` dice qué falla. Mira `var/log/app-AAAA-MM.log` y `var/log/php-AAAA-MM.log`.
2. «esquema»: falta migrar → `php bin/migrar.php`.
3. «base de datos»: comprueba `db_dsn`, usuario y contraseña en `config.php` y el estado del hosting.
4. Si empezó tras actualizar, vuelve a la versión anterior (`INSTALACION-Y-REVERSION.md`).

## Se perdieron o dañaron datos
1. Elige la copia: `php bin/restore.php copia.json.gz.enc --solo-comprobar` (no toca la base).
2. Restaura: `php bin/restore.php copia.json.gz.enc --reemplazar`. Es todo o nada.
3. **Reemplaza todo**: lo posterior a la copia se pierde; las copias anteriores a esta versión no traen
   administradores, cobros, cuotas, incidencias ni días de uso y esas tablas quedan vacías. Vuelve a dar el
   permiso con `php bin/admin.php conceder`.
4. Ejecuta `php bin/reconciliar.php` para poner al día las suscripciones con Stripe.

Sin `backup.key` no se puede abrir una copia cifrada. Guárdala fuera del servidor.

## Entrenamientos de una persona
Al reiniciar un bloque o cambiar de rutina se guardan copias: `php bin/recuperar.php` las lista y recupera.

## Stripe
* Un pago no activa Pro: revisa los envíos fallidos del webhook en Stripe y ejecuta `php bin/reconciliar.php`.
* Cobro repetido: aparece en «Cobros» y en las alertas. Reembólsalo en Stripe.

## IA
* Gasto inesperado: apágala en el panel o con `php bin/ia.php apagar`; el coach sigue con reglas.
* Consumo desconocido: `php bin/ia.php desconocidos` y `conciliar <id> <entrada> <salida>` con la factura.

## Cuenta de administración comprometida
`php bin/admin.php revocar correo`, cambia la contraseña (cierra las demás sesiones), revisa «Registro»,
y rota las claves si hubo acceso al servidor.
