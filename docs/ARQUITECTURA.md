# Documentación técnica

## Componentes
| Ruta | Contenido |
|---|---|
| `tools/forja.tpl.html`, `tools/plan-data.json` | Fuente única de la app (HTML, CSS, JS y plan) |
| `tools/motor.js`, `tools/ejercicios.json` | Motor de entrenamiento y catálogo (ver `fase-2a/MOTOR.md`) |
| `tools/reglas.json`, `tools/generador.js`, `tools/programas.json` | Reglas de entrenamiento, generador de rutinas y biblioteca (ver `fase-6b/REGLAS-DEPORTIVAS.md`). `forja-app/src/motor_rutinas.php` es el mismo generador en el servidor: `tests/fase6b/paridad.js` los compara |
| `tools/programas-ui.js` | Programas, generador, perfil y adaptación de la sesión |
| `tools/motor-ui.js` | Interfaz del motor; `build.py` la inserta en la plantilla. Su CSS está en la plantilla y, como el resto, repetido en `style.css` |
| `tools/nutricion.js`, `tools/alimentos.json` | Cálculos de alimentación y biblioteca del USDA (ver `fase-7/REGLAS-Y-FUENTES.md`) |
| `tools/modulos.js` + `modulos-local.js` o `modulos-servidor.js` | Almacén de alimentación y descanso: en el navegador o en la cuenta, con cola sin conexión |
| `tools/{nutricion,descanso,evolucion,inicio,editor}-ui.js` | Pantallas de la fase 7 |
| `tools/php-sync.js` | Sincronización con el servidor; `build.py` la inserta en `app.js` |
| `tools/build.py` | Genera `forja-app/public/assets/app.js`, `forja-app/src/app_body.html`, `vercel-site/index.html` y `tools/dist/forja.html`. **No editar esos archivos a mano** |
| `forja-app/public/` | Páginas, `api/progreso.php`, webhook, estáticos, service worker |
| `forja-app/src/` | `bootstrap` (sesión, usuario), `seguridad` (cabeceras, transacciones, límites), `log`, `progreso`, `historial`, `stripe`, `copias`, `alertas`, `salud`, `verificacion`, `consentimiento`, `dispositivo`, generador, IA, correo |
| `forja-app/bin/` | `migrar.php`, `backup.php`, `restore.php`, `recuperar.php`, `clave.php`, `reconciliar.php`, `vigilar.php`, `alertas.php`, `pro.php`, `probar-servicios.php`, `requisitos.php` (solo consola) |

## Base de datos
`usuarios` (incluye `plan`, `pro_hasta`, `stripe_*`, `gen`) · `progreso` (semana 0 = plan `{custom, over, body}`; 1–12 = series)
· `progreso_historial` (hasta 15 copias por usuario) · `rutinas` · `reset_tokens` (hash, 1 h) · `intentos` (límites, clave con hash)
· `stripe_eventos` (eventos ya procesados) · `stripe_disputas`, `stripe_duplicadas` · `consentimientos` (historial) · `verif_tokens` (hash, 24 h)
· `registros` (alimentación y descanso, una fila por dato) · `fotos` (ficha; la imagen está en `fotos-rir/`)
· `entrenos` (historial por ejercicio) · `alertas` · `sistema` (última copia, reconciliación y vigilancia). Todo lo del usuario cae con `ON DELETE CASCADE`.

## Guardado del progreso
| Petición a `api/progreso.php` | Efecto |
|---|---|
| `GET` | `{progreso:{w0..w12}, gen, hist, …}` (sin autorización no se entregan datos de salud ni de recuperación) |
| `{hist:{clave: registro\|null}}` | Añade, corrige o quita registros del historial. No depende de `gen` |
| `{semana:1..12, gen, sets}` | Añade o actualiza esas series. **Nunca borra** |
| `{semana:0, gen, plan:{custom?, over_set, over_del, body_set, body_del}}` | Cambios sobre el plan |
| `{reset:true, rid, gen, semanas, plan}` | Reemplazo total: copia al historial y `gen + 1`. Repetir el mismo `rid` no hace nada |

- Cada usuario se serializa con un bloqueo de su fila. Si `gen` no coincide: `409`.
- El navegador guarda lo pendiente en `localStorage` (`rir-pend-<usuario>`) y reintenta (al volver la red, con espera creciente y al recargar).
- Si dos dispositivos cambian **la misma serie**, gana el último que llega.
- Lo pendiente que choque con un reinicio hecho en otro dispositivo no se aplica solo; queda en `localStorage` (`rir-descartado-<usuario>`,
  hasta 10 entradas) y la app lo muestra para añadirlo (solo en huecos vacíos, del mismo ejercicio y bloque), descargarlo o descartarlo.
- Al cerrar sesión o borrar la cuenta se eliminan las claves locales de esa cuenta; las de otras cuentas sin enviar se conservan.

## Pagos (Stripe)
- `pagar.php`: quien ya es Pro o tiene una suscripción en curso va al portal. Antes de cobrar se consulta a Stripe y se reutiliza
  la sesión de pago abierta; peticiones simultáneas comparten clave de idempotencia.
- `stripe-webhook.php`: verifica la firma (5 min), ignora eventos repetidos o atrasados, exige `payment_status` pagado.
- `bin/reconciliar.php` (cron) pone cada cuenta como dice Stripe; si Stripe no responde no cambia nada.

| Situación | Acceso |
|---|---|
| `active`, `trialing` | Pro hasta fin de periodo + 3 días (sin fecha de periodo: 35 días) |
| Recién pagado, sin periodo confirmado | 3 días provisionales |
| `past_due` | Gracia de `stripe_gracia_dias` (7) |
| `canceled`, `unpaid`, `incomplete_expired`, `paused` | Gratis |
| `incomplete` | Sin cambios |
| Reembolso total | Suspendido (`pro_bloqueo`) hasta un pago posterior |
| Disputa | Suspendido; vuelve si se gana. Perdida: se cancela la suscripción |
| Suscripción de Stripe sin fecha de fin | Gratis. (Un Pro puesto a mano, sin suscripción, no caduca) |

- Suscripción duplicada: se cancela la repetida (`stripe_cancelar_duplicadas`) y se avisa; el reembolso es manual.
- Borrar la cuenta cierra la sesión de pago abierta y cancela todas las suscripciones; si Stripe no responde, no se borra y se avisa.
- `stripe_api_base` existe solo para las pruebas. No definirlo en producción.

## Funciones Pro (comprobadas en el servidor)
Rutinas sin límite (gratis: `free_monthly_routines`, cupo apartado en transacción) y coach IA (`ia_solo_pro`, por defecto `true`; tope `ia_max_por_dia`).

**Fase 3:** toda consulta a la IA pasa por `src/ia_consumo.php` (cuotas, idempotencia, concurrencia, registro e interruptor:
`bin/ia.php`). El chat está en `src/coach*.php`, `public/api/coach.php` y `public/assets/coach.js`; tablas `ia_consumo` y
`coach_*`. Detalle en `fase-3/COACH.md`.
El plan, la biblioteca de programas, el generador por reglas de la app y el registro son gratuitos.

**Fase 6B:** la rutina de la IA se completa con el catálogo y se valida con `reglas.json`; si no cumple, se usa la de reglas.

## Controles de seguridad
- Correo confirmado (`email_estado`) para pagar y usar la IA; las cuentas anteriores quedan como `previo`, sin restricciones.
- Datos de salud: solo con autorización vigente (`consentimiento.php`, versión `SALUD_VERSION`).
- Copias cifradas con XChaCha20-Poly1305; la clave vive fuera de la web (`bin/clave.php`).
- Dispositivo conocido (`rir_disp`): cupo propio de intentos (10/15 min) para que un ataque ajeno no bloquee a la persona.
- Alertas (`alertas.php`) y estado (`salud.php`: sin token solo ok/fallo).
- Sesión: modo estricto, `HttpOnly`, `SameSite=Lax`, `Secure` con HTTPS, 30 días; se invalida al cambiar la contraseña.
- CSRF en formularios, API y cierre de sesión. Cabeceras: CSP con `nonce`, `nosniff`, anti-marcos, `Referrer-Policy`, HSTS.
- Límites (ventana): acceso 5/15 min por correo+IP, 20 por correo, 50 por IP; registro 10/h por IP; recuperación 3/h por correo, 10/h por IP;
  cuenta 10/15 min; pago 10/10 min; exportación 20/10 min.
- Registros en `forja-app/var/log/` (JSON, sin correos ni IP en claro, 90 días). Eventos: `login_fallido`, `login_bloqueado`, `registro`,
  `password_cambiada`, `password_restablecida`, `reset_enviado`, `cuenta_borrada`, `stripe_evento`, `webhook_firma_invalida`, `suscripcion_duplicada`, `error`.
  Conviene revisar `suscripcion_duplicada` (posible cobro doble a reembolsar) y `error`.

## Pruebas
`bash tests/todas.sh [carpeta]` ejecuta todos los conjuntos en paralelo. `npm test` (estática, service worker, flujo PHP, fase 1 y fase 1B). Requiere Node, Playwright, Python 3 y PHP ≥ 8.1.
`MYSQL_DSN=… MYSQL_USER=… MYSQL_PASS=… bash tests/run-fase1.sh` (o `run-fase1b.sh`) contra una base MySQL/MariaDB recién creada.
`IA_PORT=… MAIN=$PWD/tests/fase7/rendimiento.js bash tests/run-fase1b.sh` mide tiempos con tres años de datos.
`bash tests/apache.sh` comprueba las reglas `.htaccess` con Apache.
