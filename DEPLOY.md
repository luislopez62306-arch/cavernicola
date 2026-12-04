# Puesta en marcha

Todo lo de código está probado (también contra MariaDB 10.11 real, compatible con el MySQL de Hostinger).
Lo que sigue lo tienes que hacer tú, porque necesita tus cuentas.

## A. App con cuentas en Hostinger (≈20 min)
1. **Dominio + SSL:** hPanel → SSL → activa el certificado gratuito y fuerza HTTPS (sin HTTPS no se instala como app).
2. **Base de datos:** hPanel → Bases de datos → MySQL → crea base y usuario. Abre phpMyAdmin → SQL → pega `forja-app/schema.sql` → Ejecutar.
3. **Subir archivos:** sube el contenido de `forja-app/` (el zip, sin `vendor/` ni `config.php`).
   El dominio debe apuntar a la carpeta `public/` (hPanel → Sitios web → Avanzado, o sube `public/` a `public_html` y el resto un nivel arriba).
4. **Configuración:** copia `config.example.php` a `config.php` y llena `db_dsn`, `db_user`, `db_pass`, `app_url` y `mail_from` (un correo de tu dominio, créalo en hPanel → Correos).
5. **Prueba en vivo (checklist):**
   - [ ] Crear cuenta y entrar.
   - [ ] Anotar kg/reps, recargar: se conservan.
   - [ ] "¿Olvidaste tu contraseña?" con tu correo: llega el email (revisa spam). Si no llega, usa SMTP (Resend/Brevo) en lugar de `mail()`.
   - [ ] Cuenta → Descargar mis datos y Borrar cuenta.
   - [ ] Instalar en el móvil (Chrome "Instalar app" / Safari "Añadir a pantalla de inicio").
6. **Copias:** hPanel → Avanzado → Cron jobs → diario:
   `php /home/USUARIO/domains/TUDOMINIO/forja-app/bin/backup.php /home/USUARIO/backups-forja`

## B. Versión estática en Vercel (≈5 min, sin cuentas)
1. `npm i -g vercel` → `cd vercel-site` → `vercel --prod` (o arrastra la carpeta en vercel.com/new).
2. Comprueba que abre, que se instala como app y que lo anotado se conserva (se guarda en el propio dispositivo).

## C. Antes de cobrar o abrir al público
- [ ] Abogado revisa `terminos.php` y `privacidad.php` (datos de salud = categoría sensible en la UE/LatAm).
- [ ] Completa en esos textos el nombre legal y correo de contacto reales.
- [ ] Pagos (Stripe) y Coach IA (clave de Anthropic en `config.php`) solo cuando los necesites.
