# Puesta en marcha

Las pruebas automáticas pasan (también contra MariaDB 10.11). **Stripe, el correo, el coach IA y Hostinger no se han probado en real.**
¿Ya tenías la app instalada? Sigue primero `docs/fase-1/INSTALACION-Y-REVERSION.md`, `docs/fase-1b/INSTALACION-Y-REVERSION.md`, `docs/fase-2a/`, `docs/fase-3/`, `docs/fase-4-5/`, `docs/fase-6b/` y `docs/fase-7/` (en cada una, `INSTALACION-Y-REVERSION.md`).
Lo que sigue lo tienes que hacer tú, porque necesita tus cuentas.

> **Guía actual: `docs/fase-8/INSTALACION-HOSTINGER.md`** (ensayo primero, con el ZIP limpio que genera `tools/empaquetar.sh`). Lo de abajo es el resumen anterior.

## A. App con cuentas en Hostinger (≈20 min)
1. **Dominio + SSL:** hPanel → SSL → activa el certificado gratuito y fuerza HTTPS (sin HTTPS no se instala como app).
2. **Base de datos:** hPanel → Bases de datos → MySQL → crea base y usuario. Abre phpMyAdmin → SQL → pega `forja-app/schema.sql` → Ejecutar.
3. **Subir archivos:** sube el **contenido** de `forja-app/` a la carpeta del dominio (`public_html`). Su `.htaccess` sirve `public/` y bloquea lo demás;
   no separes las carpetas. También funciona si el dominio apunta a `public/` (`tests/apache-rutas.sh`).
4. **Configuración:** copia `config.example.php` a `config.php` y llena `db_dsn`, `db_user`, `db_pass`, `app_url` y `mail_from` (un correo de tu dominio, créalo en hPanel → Correos).
   Comprueba el servidor con `php bin/requisitos.php` (requisitos y ensayo: `docs/fase-7/REQUISITOS-HOSTINGER.md`; antes de abrir: `docs/fase-7/CHECKLIST-LANZAMIENTO.md`).
5. **Prueba en vivo (checklist):**
   - [ ] Crear cuenta y entrar.
   - [ ] Anotar kg/reps, recargar: se conservan.
   - [ ] "¿Olvidaste tu contraseña?" con tu correo: llega el email (revisa spam). Si no llega, usa SMTP (Resend/Brevo) en lugar de `mail()`.
   - [ ] Cuenta → Descargar mis datos y Borrar cuenta.
   - [ ] Instalar en el móvil (Chrome "Instalar app" / Safari "Añadir a pantalla de inicio").
6. **Copias:** hPanel → Avanzado → Cron jobs → diario:
   `php /home/USUARIO/domains/TUDOMINIO/forja-app/bin/backup.php /home/USUARIO/backups-rir`
   Las copias salen cifradas: **guarda `claves-rir/backup.key` fuera del servidor** y ejecuta `php bin/clave.php confirmar`.
   Restaurar: `php bin/restore.php archivo.json.gz.enc --reemplazar`. Descarga de vez en cuando una copia fuera del servidor.
7. **Vigilancia:** cron cada hora `php …/bin/vigilar.php` y cada 6 horas `php …/bin/reconciliar.php`. Pon `alerta_correo` en `config.php`.

## B. Versión estática en Vercel (≈5 min, sin cuentas)
1. `npm i -g vercel` → `cd vercel-site` → `vercel --prod` (o arrastra la carpeta en vercel.com/new).
2. Comprueba que abre, que se instala como app y que lo anotado se conserva (se guarda en el propio dispositivo).

## C. Cobros, correo y coach IA (opcional, sin tocar código)
Todo se activa rellenando `config.php`; si lo dejas vacío, la app funciona igual en modo gratis.
- **Correo fiable (Resend):** crea cuenta en resend.com, verifica tu dominio y pon `resend_api_key` y `mail_from` (un correo de ese dominio).
- **Cobros (Stripe):**
  1. En Stripe crea un Producto con precio recurrente mensual → copia el `price_...` a `stripe_price`.
  2. API keys → `stripe_secret` (empieza con `sk_test_` para probar; cambia a `sk_live_` al lanzar).
  3. Developers → Webhooks → añade `https://TUDOMINIO/stripe-webhook.php` con los eventos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed` → copia el `whsec_...` a `stripe_webhook_secret`.
  4. Activa el Customer Portal en Stripe (Settings → Billing → Customer portal) para que los usuarios gestionen o cancelen.
  5. Prueba con la tarjeta 4242 4242 4242 4242 en modo test: Cuenta → "Hazte Pro" → debe pasar a Pro.
  - Si ya tenías la base creada antes de los pagos, ejecuta una vez `migracion-pagos.sql` en phpMyAdmin.
- **Coach IA:** crea una clave en platform.claude.com y ponla en `anthropic_api_key`. Por defecto (`ia_solo_pro` = `true`) es una ventaja del plan Pro, con un máximo diario (`ia_max_por_dia`). Ejecuta `composer install --no-dev`, revisa las opciones `ia_*` (límites) y pon un límite de gasto en la consola de Anthropic.

## D. Antes de cobrar o abrir al público
- [ ] Haz las pruebas de `docs/fase-1b/PRUEBAS-SERVICIOS-REALES.md`.
- [ ] Abogado revisa `terminos.php` y `privacidad.php` (datos de salud = categoría sensible en la UE/LatAm).
- [ ] Completa en esos textos el nombre legal y correo de contacto reales.
- [ ] Pagos (Stripe) y Coach IA (clave de Anthropic en `config.php`) solo cuando los necesites.
