# Forja Hipertrofia

Rutinas de hipertrofia de 6 semanas con registro de series, temporizador de descanso, cuestionario que genera tu rutina y técnicas de intensidad.

| Carpeta | Qué es | Dónde se publica |
|---|---|---|
| `forja-app/` | App PHP + MySQL con cuentas, sesiones, recuperación de contraseña y progreso en el servidor | Hostinger (ver `forja-app/README.md`) |
| `vercel-site/` | Versión estática sin cuentas (guarda en el dispositivo), con PWA | Vercel (`npx vercel --prod`) |
| `capacitor/` | Configuración opcional para empaquetar como app de tienda | App Store / Google Play |
| `docs/` | PDFs de rutinas de referencia | — |
| `index.html` | Página independiente, no forma parte de Forja | — |

Ambas versiones son instalables como PWA (manifest, service worker, íconos).

## Mantenimiento
- **Edita solo `tools/forja.tpl.html`** (lógica y estilos) y `tools/plan-data.json` (plan fijo), luego `python3 tools/build.py`. Eso regenera `vercel-site/index.html` y `forja-app/public/assets/app.js`; el HTML de `forja-app/public/app.php` y su `style.css` se editan a mano.
- **Pruebas:** `npm test` (ver `tests/README.md`). El workflow de GitHub las ejecuta en cada push.
- **Copias de seguridad:** `php forja-app/bin/backup.php /ruta/fuera/de/public_html` desde un cron diario (guarda 14 días).
- **Datos del usuario:** en Cuenta puede descargar sus datos (JSON) o borrar la cuenta.
