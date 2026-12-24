# Instalación en Hostinger, paso a paso

Nadie ha ejecutado esto en Hostinger todavía. Los pasos se comprobaron con Apache, PHP 8.3 y MariaDB 10.11; los nombres de los menús
salen de la ayuda de Hostinger y pueden haber cambiado. **Haz primero el ensayo (parte A). No abras producción hasta terminarlo.**

Necesitas: un plan con PHP y MySQL, un dominio, `forja-app.zip` y acceso SSH (recomendado; sin él no puedes ejecutar varias órdenes).

## Parte A · Ensayo

### 1. Subdominio
hPanel → Websites → tu sitio → Domains → **Add subdomain**: `ensayo`, con carpeta propia. Activa el SSL gratuito del subdominio.
Protégelo con **Password Protect Directories** para que no entre nadie más ni lo indexen los buscadores. Quítalo solo mientras
pruebas el aviso de Stripe, que no puede escribir contraseñas.

### 2. PHP
Websites → Manage site → **PHP Configuration**:
* Versión 8.3 (mínimo 8.1).
* Extensiones: `pdo_mysql`, `mbstring`, `openssl`, `sodium`, `curl`, `zlib`, `gd`, `exif`.
* Opciones: `upload_max_filesize` y `post_max_size` 16M; `memory_limit` 256M.

### 3. Base de datos
Crea una base y un usuario **solo para el ensayo**. En phpMyAdmin, pestaña SQL, pega `schema.sql` y ejecútalo.

### 4. Archivos
Sube el ZIP y extráelo. Mueve el **contenido** de la carpeta `forja-app` a la carpeta del subdominio, incluido `.htaccess` (está oculto:
actívalo en el administrador de archivos). No separes `public/` del resto. Las librerías ya vienen dentro: no hace falta Composer.

### 5. Configuración
Copia `config.ensayo.example.php` como `config.php` y rellena:

| Dato | Valor |
|---|---|
| `db_dsn`, `db_user`, `db_pass` | los del paso 3 |
| `app_url` | `https://ensayo.TUDOMINIO` sin barra final |
| `codigos_invitacion` | uno o más textos largos: `php -r "echo bin2hex(random_bytes(12));"` |
| `backup_key_file`, `fotos_key_file`, `fotos_dir` | carpetas propias en `/home/USUARIO/`, fuera de `public_html` |
| `alerta_correo`, `soporte_correo` | tu correo de avisos y el que verán los participantes |
| `salud_token` | 24 o más caracteres al azar |

Permisos: `config.php` en 600 si el hosting lo admite.

### 6. Comprobar
```
php bin/requisitos.php      # sin ninguna línea «FALTA»
php bin/vigilar.php
```
La consola puede usar otra versión de PHP que la web. Para elegirla: `/opt/alt/php83/usr/bin/php bin/requisitos.php`.
En el navegador: `https://ensayo…/config.php`, `/src/bootstrap.php` y `/bin/backup.php` deben responder 403 o 404, nunca contenido.

### 7. Tareas programadas
Advanced → **Cron Jobs**, tipo PHP. Hostinger pone delante `/usr/bin/php`; escribe la ruta completa desde `/home`.

| Cuándo | Orden |
|---|---|
| Cada día, 04:10 | `…/bin/backup.php /home/USUARIO/ensayo-copias` |
| Cada hora, minuto 20 | `…/bin/vigilar.php` |
| Cada 6 horas, minuto 40 | `…/bin/reconciliar.php` (solo si hay Stripe) |

Una tarea guardada no se edita: se borra y se crea otra. Al día siguiente mira el panel → Sistema: deben salir la última copia y la última revisión.

### 8. Claves y primera copia
```
php bin/backup.php /home/USUARIO/ensayo-copias
php bin/clave.php estado
```
Descarga `backup.key` y `fotos.key` y guárdalas en un gestor de contraseñas, **separadas de las copias**. Después: `php bin/clave.php confirmar`.

### 9. Administración
Regístrate con tu código y ejecuta `php bin/admin.php conceder tu@correo`. Usa una contraseña larga que no uses en otro sitio.

### 10. Ensayar una restauración
Sube una foto de prueba, haz una copia y sigue «Servidor nuevo» de `RECUPERACION.md` en una base vacía. Si no puedes recuperar, no sigas.

### 11. Correo
1. Crea `no-responder@TUDOMINIO` o usa un proveedor (la app admite Resend: `resend_api_key`). Configura SPF y DKIM como indique.
2. `php bin/probar-servicios.php correo tu@correo` y mira también el spam.
3. Prueba confirmar la cuenta y recuperar la contraseña.

### 12. Stripe en modo prueba (cuando quieras cobrar)
1. En Stripe, **modo de prueba**: producto con precio recurrente → `stripe_price`; clave `sk_test_…` → `stripe_secret`.
2. Webhook hacia `https://ensayo…/stripe-webhook.php` → `stripe_webhook_secret`, con: `checkout.session.completed`,
   `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`.
3. Activa el portal de cliente (cambiar tarjeta y cancelar).
4. `php bin/probar-servicios.php stripe` y la tabla de casos de `docs/fase-1b/PRUEBAS-SERVICIOS-REALES.md`.

Con `'entorno' => 'ensayo'`, una clave que no sea `sk_test_` deja los cobros apagados.

### 13. Anthropic (opcional, cuesta dinero)
1. En su consola: clave propia para el ensayo y **límite de gasto**.
2. `anthropic_api_key`; copia el precio vigente a `ia_tarifas` y pon `ia_presupuesto_global_mes` y `ia_presupuesto_usuario_mes`.
3. `php bin/probar-servicios.php ia --confirmo-coste` hace una llamada de pago.
4. Haz a mano una muestra de `EVALUACION-COACH.md` y lee las respuestas. `php bin/ia.php apagar` la corta al momento.

### 14. Monitoreo
Un monitor externo que pida `https://ensayo…/salud.php` cada 5 minutos: 200 es correcto, 503 es fallo. Para ver el detalle, cabecera
`X-Salud-Token`. Las alertas llegan a `alerta_correo`.

## Parte B · Producción (después de la beta)
Repite 1–14 con dominio, base, claves y carpetas propias y `config.example.php`. Además:
* No copies al sitio real la base ni las claves del ensayo.
* HTTPS: `.htaccess` ya redirige. Comprueba que `http://` pasa a `https://`.
* `CHECKLIST-REVISION.md` firmada y `PENDIENTES.md` sin bloqueos.

## Actualizar desde la fase 7
1. Copia: `php bin/backup.php …` y descarga la carpeta de la app.
2. **No hay migración de base de datos** en esta versión. `php bin/migrar.php` debe decir que ya está al día. Desde versiones anteriores
   a la 7, migra antes de subir el código.
3. Activa la extensión `sodium` y sube el código. No pises `config.php` ni borres `var/`, `claves-rir/`, `fotos-rir/`.
4. `php bin/requisitos.php`, después `php bin/fotos.php cifrar` y `php bin/fotos.php estado`.
5. **Guarda `claves-rir/fotos.key` fuera del servidor.** Es nueva en esta versión.
6. El registro sigue abierto como antes salvo que pongas `'registro' => 'invitacion'`.

Los móviles descargan la versión nueva solos (caché `forja-v22`).
