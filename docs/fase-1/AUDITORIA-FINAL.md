# Fase 1 · Informe final

Punto de partida: `e768fdd`. Nada se ha desplegado, no se han contratado servicios, pedido claves ni hecho cobros.

## Resultado de las pruebas (código final)
| Prueba | Entorno | Resultado | Evidencia |
|---|---|---|---|
| `npm test` (estática 11, service worker 4, flujo PHP 14, seguridad 38, navegador 10) | SQLite | 77/77 | `evidencias/07-final-sqlite.txt` |
| Seguridad 38 + navegador 10 | MariaDB 10.11 | 48/48 | `08-final-mariadb.txt` |
| Migración de base antigua (script y SQL) y restauración | MariaDB 10.11 | correcta | `05-mariadb.txt` |
| Reglas `.htaccess` | Apache 2.4 | 32/32 | `04-apache.txt` |
| Código anterior sobre el esquema nuevo (reversión) | SQLite | 14/14 | `06-reversion.txt` |
| `composer audit`, `npm audit`, sintaxis PHP | — | sin avisos | `09-dependencias.txt` |
| `npm test` en GitHub Actions (commit `2833d5d`) | Ubuntu, PHP 8.3 | correcta | pestaña Actions del repositorio |

Antes de corregir: `01-antes-de-corregir.txt` (2 de 34). Las pruebas A10, C13, E4, E5 y K se añadieron después.
`05-mariadb.txt` incluye dos líneas `FAIL` de la restauración que se explican y se repiten en el mismo archivo
(una por un fallo real de `backup.php`, ya corregido; otra por comparar con distinto orden de columnas).

## Hallazgos de la auditoría inicial
| # | Hallazgo | Estado |
|---|---|---|
| 1–3 | Pérdida de progreso (entre dispositivos, sin conexión, al reiniciar) | Corregido (B1–B4, K1–K6, K10) |
| 4 | Borrar cuenta no cancelaba la suscripción | Corregido (C10, C11), con Stripe simulado |
| 5–6 | Copias publicables y sin restauración | Corregido (E1–E5) |
| 7 | Repositorio expuesto en `public_html` | Corregido (Apache) |
| 8–12 | Webhook y checkout | Corregido (C1–C9, C12, C13), con Stripe simulado |
| 13–15 | Sesiones tras cambiar clave, fuerza bruta, spam de recuperación | Corregido (A1–A4) |
| 16, 23 | Coach IA abierto a gratis; límite superable | Corregido (D1, D2) |
| 17, 25 | Errores visibles y sin registro | Corregido (F1, F2) |
| 18–22 | Cabeceras, sesión, cierre por GET, entradas raras, claves largas | Corregido (A5–A9) |
| 24 | Coach IA bloqueaba los guardados | Corregido en el código; **sin prueba** (requiere la API real) |
| 26, 29 | Rutinas mal formadas; sin migraciones | Corregido (B5, G1) |
| 27 | Service worker | Corregido (`03-pwa-antes.txt` → `03-pwa-despues.txt`) |
| 28 | Privacidad incompleta | Texto actualizado; **falta revisión legal** |
| 30–32 | JSON sin escapar, cookie tras proxy, enlace relativo | Corregido |
| 33 | El registro revela si un correo existe | **Se mantiene** (usabilidad; limitado a 10/h por IP) |
| 34 | Repositorio público | **Decisión tuya** |

## Cambios de comportamiento que notarás
1. El coach IA pasa a ser solo Pro (si tu `config.php` dice `ia_solo_pro => false`, cámbialo).
2. Todas las sesiones se cierran una vez al actualizar.
3. Tras 5 contraseñas erróneas hay 15 minutos de espera. Máximo 72 caracteres.
4. En la app PHP ya no se reasignan automáticamente registros del plan antiguo (podía borrar series); la versión estática lo sigue haciendo, con copia previa.
5. Stripe necesita dos eventos más en el webhook.

## No verificado
- Stripe real (ni en modo test), Resend o `mail()`, API de Anthropic.
- Hostinger (usa LiteSpeed; se probó con Apache), HTTPS real, cron, Vercel.
- Móviles reales y Safari/iOS (solo Chromium).
- El artifact de Claude no se ha vuelto a publicar y conserva su guardado anterior.

## Problemas pendientes y riesgos
| Riesgo | Detalle / siguiente paso |
|---|---|
| Sin verificación de correo | Alguien puede registrarse con un correo ajeno. Requiere envío de correo funcionando |
| Reembolsos y disputas | No se atienden `charge.refunded` / `charge.dispute.*`: revisar en el panel de Stripe |
| Cobro atrasado | Si la renovación falla tras anunciarse activa, el Pro puede durar hasta el final de ese periodo |
| Datos sin cifrar | Base y copias en claro (incluyen medidas corporales). Cifrar las copias y guardar una fuera del servidor |
| Consentimiento de salud | Falta casilla explícita para medidas y lesiones; consultar con un abogado |
| Bloqueo por terceros | Quien conozca tu correo puede forzar 15 min de espera (20 intentos) |
| Límites por IP | Si Hostinger antepone un proxy, `REMOTE_ADDR` podría ser compartida |
| Tiempo de respuesta | La recuperación tarda más si el correo existe |
| Misma serie en dos dispositivos | Gana la última escritura |
| Reinicio en otro dispositivo | Lo pendiente del atrasado no se aplica; queda en el navegador, sin botón para recuperarlo |
| App PHP sin conexión | Lo ya abierto sigue guardando; recargar sin red muestra la pantalla "Sin conexión" |
| Sin alertas | Los registros hay que revisarlos a mano |
| CSP | Permite estilos en línea (los usa la interfaz) |

## Errores míos detectados por las pruebas antes de entregar
Al reescribir la sincronización introduje una reasignación que borraba series al recargar (K9), un reenvío incompleto si se perdía
la respuesta (K10), un bloqueo para volver a suscribirse (C13), la invalidación del token de otra pestaña (A10) y una copia que
fallaba sin la carpeta `public/` (E4). Los cinco están corregidos y cubiertos. También corregí `tests/run-php.sh`, que dejaba un servidor abierto.

## Recomendación para la fase 2
Probar Stripe en modo test y el correo en tu hosting, hacer un ensayo de restauración allí y añadir verificación de correo.
