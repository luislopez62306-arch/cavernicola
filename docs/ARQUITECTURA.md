# Documentación técnica

## Componentes
| Ruta | Contenido |
|---|---|
| `tools/forja.tpl.html`, `tools/plan-data.json` | Fuente única de la app (HTML, CSS, JS y plan) |
| `tools/php-sync.js` | Sincronización con el servidor; `build.py` la inserta en `app.js` |
| `tools/build.py` | Genera `forja-app/public/assets/app.js`, `forja-app/src/app_body.html`, `vercel-site/index.html` y `tools/dist/forja.html`. **No editar esos archivos a mano** |
| `forja-app/public/` | Páginas, `api/progreso.php`, webhook, estáticos, service worker |
| `forja-app/src/` | `bootstrap` (sesión, usuario), `seguridad` (cabeceras, transacciones, límites), `log`, `progreso`, `stripe`, `copias`, generador, IA, correo |
| `forja-app/bin/` | `migrar.php`, `backup.php`, `restore.php`, `recuperar.php` (solo consola) |

## Base de datos
`usuarios` (incluye `plan`, `pro_hasta`, `stripe_*`, `gen`) · `progreso` (semana 0 = plan `{custom, over, body}`; 1–6 = series)
· `progreso_historial` (hasta 15 copias por usuario) · `rutinas` · `reset_tokens` (hash, 1 h) · `intentos` (límites, clave con hash)
· `stripe_eventos` (eventos ya procesados). Todo lo del usuario cae con `ON DELETE CASCADE`.

## Guardado del progreso
| Petición a `api/progreso.php` | Efecto |
|---|---|
| `GET` | `{progreso:{w0..w6}, gen}` |
| `{semana:1..6, gen, sets}` | Añade o actualiza esas series. **Nunca borra** |
| `{semana:0, gen, plan:{custom?, over_set, over_del, body_set, body_del}}` | Cambios sobre el plan |
| `{reset:true, rid, gen, semanas, plan}` | Reemplazo total: copia al historial y `gen + 1`. Repetir el mismo `rid` no hace nada |

- Cada usuario se serializa con un bloqueo de su fila. Si `gen` no coincide: `409`.
- El navegador guarda lo pendiente en `localStorage` (`rir-pend-<usuario>`) y reintenta (al volver la red, con espera creciente y al recargar).
- Si dos dispositivos cambian **la misma serie**, gana el último que llega.
- Lo pendiente que choque con un reinicio hecho en otro dispositivo no se aplica; queda en `localStorage` (`rir-descartado-<usuario>`).

## Pagos (Stripe)
- `pagar.php`: quien ya es Pro o tiene una suscripción en curso va al portal. El checkout lleva `metadata[uid]` y clave de idempotencia (10 min).
- `stripe-webhook.php`: verifica la firma (5 min), ignora eventos repetidos o atrasados, exige `payment_status` pagado.

| Estado de la suscripción | Acceso |
|---|---|
| `active`, `trialing` | Pro hasta fin de periodo + 3 días |
| `past_due` | Conserva lo que tenía mientras Stripe reintenta |
| `canceled`, `unpaid`, `incomplete_expired`, `paused` | Gratis |
| `incomplete` | Sin cambios |

- Borrar la cuenta cancela antes la suscripción; si no se puede, no se borra.
- `stripe_api_base` existe solo para las pruebas. No definirlo en producción.

## Funciones Pro (comprobadas en el servidor)
Rutinas sin límite (gratis: `free_monthly_routines`, cupo apartado en transacción) y coach IA (`ia_solo_pro`, por defecto `true`; tope `ia_max_por_dia`).
El plan de 6 semanas y el registro son gratuitos.

## Controles de seguridad
- Sesión: modo estricto, `HttpOnly`, `SameSite=Lax`, `Secure` con HTTPS, 30 días; se invalida al cambiar la contraseña.
- CSRF en formularios, API y cierre de sesión. Cabeceras: CSP con `nonce`, `nosniff`, anti-marcos, `Referrer-Policy`, HSTS.
- Límites (ventana): acceso 5/15 min por correo+IP, 20 por correo, 50 por IP; registro 10/h por IP; recuperación 3/h por correo, 10/h por IP;
  cuenta 10/15 min; pago 10/10 min; exportación 20/10 min.
- Registros en `forja-app/var/log/` (JSON, sin correos ni IP en claro, 90 días). Eventos: `login_fallido`, `login_bloqueado`, `registro`,
  `password_cambiada`, `password_restablecida`, `reset_enviado`, `cuenta_borrada`, `stripe_evento`, `webhook_firma_invalida`, `suscripcion_duplicada`, `error`.
  Conviene revisar `suscripcion_duplicada` (posible cobro doble a reembolsar) y `error`.

## Pruebas
`npm test` (estática, service worker, flujo PHP, seguridad e integridad, sincronización en navegador). Requiere Node, Playwright, Python 3 y PHP ≥ 8.1.
`MYSQL_DSN=… MYSQL_USER=… MYSQL_PASS=… bash tests/run-fase1.sh` contra una base MySQL/MariaDB recién creada.
`bash tests/apache.sh` comprueba las reglas `.htaccess` con Apache.
