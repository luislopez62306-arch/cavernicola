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
