# Fase 1 · Auditoría inicial

Estado auditado: commit `e768fdd` (antes de cualquier cambio). Datos de prueba ficticios.
Evidencia: [`evidencias/01-antes-de-corregir.txt`](evidencias/01-antes-de-corregir.txt) (34 pruebas: 2 pasan, 32 fallan).

"Prueba" = reproducido con una prueba automática. "Código" = visto en el código, sin reproducción.

## Arquitectura

| Parte | Qué es | Dónde guarda |
|---|---|---|
| `forja-app/` | PHP 8 + MySQL, pensada para Hostinger. Cuentas, registro, generador, pagos, coach IA | MySQL |
| `vercel-site/` | PWA estática generada desde la misma plantilla | `localStorage` del navegador |
| Artifact | Prototipo generado desde la misma plantilla | Base del artifact |
| `tools/` | Fuente única (`forja.tpl.html` + `plan-data.json`) y `build.py` | — |
| `tests/` | Pruebas de navegador (estática y PHP con SQLite) | temporal |

Dependencias: `composer audit` sin avisos sobre `composer.lock` (SDK de Anthropic).

## Hallazgos

### Críticos

| # | Hallazgo | Impacto | Evidencia |
|---|---|---|---|
| 1 | Cada guardado reemplaza la semana completa. Dos dispositivos, o una pestaña vieja, borran series | Pérdida de progreso | Prueba B1, B2, B4 |
| 2 | Lo anotado sin conexión, o si falla el guardado, se pierde al recargar; si la carga inicial falla, se descarta sin avisar | Pérdida de progreso | Código (`persist`, `initStore`) |
| 3 | Empezar un bloque o adoptar otra rutina borra el registro sin copia, en 7 peticiones no atómicas | Pérdida irreversible | Prueba B3 |
| 4 | Borrar la cuenta no cancela la suscripción de Stripe | Cobros a alguien sin cuenta | Prueba C10, C11 |
| 5 | La carpeta de copias por defecto queda dentro de `public_html` si se instala como indica el README | Descarga pública de correos y hashes | Prueba E1 |
| 6 | No existe forma de restaurar una copia | Las copias no sirven ante un desastre | Prueba E2, E3 |
| 7 | El README instala el repositorio entero en `public_html` y la raíz no tiene reglas de bloqueo (`.git`, `tools/`, `tests/`, `docs/`) | Exposición de código e historial | Código |

### Altos

| # | Hallazgo | Evidencia |
|---|---|---|
| 8 | Webhook: activa Pro con un checkout sin pagar | Prueba C1 |
| 9 | Webhook: sin control de duplicados ni de orden; un reenvío o evento atrasado reactiva Pro | Prueba C3, C4 |
| 10 | Webhook: cancelar *otra* suscripción del mismo cliente quita Pro | Prueba C5 |
| 11 | Webhook: `past_due` quita Pro al instante; no lee el fin de periodo de la API nueva | Prueba C6, C7 |
| 12 | `pagar.php` crea otra suscripción aunque ya seas Pro; sin idempotencia (cobro doble posible) | Código, C8, C9 |
| 13 | Cambiar o restablecer la contraseña no cierra las demás sesiones | Prueba A1, A2 |
| 14 | El límite de intentos vive en la sesión: borrando cookies no hay límite | Prueba A3 |
| 15 | Recuperación de contraseña sin límite (spam de correos) y con varios enlaces vivos | Prueba A4 |
| 16 | El coach IA queda abierto a cuentas gratis por defecto, aunque la página de Cuenta lo vende como Pro; sin tope diario (coste) | Prueba D1 |
| 17 | Sin manejador de errores: con `display_errors` activo se muestra la traza con rutas y consulta | Prueba F2 |

### Medios

| # | Hallazgo | Evidencia |
|---|---|---|
| 18 | Sin cabeceras de seguridad (CSP, nosniff, anti-clickjacking, Referrer-Policy) | Prueba A5 |
| 19 | `session.use_strict_mode` apagado; duración en servidor de 24 min frente a una cookie de 30 días (se cierra la sesión sola) | Prueba A6 / Código |
| 20 | Cierre de sesión por GET sin token | Prueba A7 |
| 21 | Campos enviados como lista generan avisos PHP | Prueba A8 |
| 22 | Contraseñas >72 bytes se truncan sin avisar (bcrypt) | Prueba A9 |
| 23 | El límite gratis de rutinas se puede superar con peticiones simultáneas | Prueba D2 (intermitente) |
| 24 | El coach IA mantiene bloqueada la sesión hasta 60 s: los guardados esperan | Código |
| 25 | Sin registro de eventos de seguridad | Prueba F1 |
| 26 | La API acepta rutinas mal formadas que rompen la app del propio usuario | Prueba B5 |
| 27 | Service worker: cachea respuestas de error; en la versión estática cualquier navegación reemplaza la portada en caché; borra cachés ajenas del mismo origen | Código |
| 28 | Privacidad: no menciona Stripe, Resend, Google Fonts, medidas corporales, copias ni plazos; la fecha de "última actualización" es siempre la de hoy | Código |
| 29 | Sin migraciones repetibles | Prueba G1 |

### Bajos

| # | Hallazgo |
|---|---|
| 30 | `app.php`: `str_replace('<','<',…)` no escapa nada (el JSON es estático y `json_encode` escapa `/`, sin explotación conocida) |
| 31 | La cookie de sesión no es `secure` detrás de un proxy que termina HTTPS |
| 32 | El enlace de recuperación sale relativo si falta `app_url` |
| 33 | El registro revela si un correo ya existe (decisión habitual de usabilidad) |
| 34 | El repositorio de GitHub es **público** (no se hallaron secretos en el historial) |

## Lo que ya estaba bien

Consultas preparadas en todo el código, salida escapada con `e()` / `textContent`, CSRF en formularios y API,
`password_hash`, `session_regenerate_id` al entrar, tokens de recuperación con hash y caducidad,
verificación HMAC del webhook con `hash_equals`, `ON DELETE CASCADE`, exportación y borrado de datos.
