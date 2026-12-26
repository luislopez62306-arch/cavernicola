# Fase 1B · Informe técnico

Cierre de seguridad y preparación comercial. **No se desplegó nada, no hubo cobros ni llamadas con claves reales y no se
declara cumplimiento legal.** Stripe, correo e IA solo se han probado contra dobles.

## Qué se hizo

| # | Pedido | Implementado | Pruebas |
|---|---|---|---|
| 1 | Cifrado de respaldos y claves | XChaCha20-Poly1305, clave fuera de la web, rotación (`bin/clave.php`), se restauran las copias anteriores, `--cifrar-antiguas` | R1–R12, M1–M3 |
| 2 | Verificación de correo | Token de 24 h de un solo uso (solo se guarda su huella), ligado a la cuenta, reenvío limitado. Sin confirmar: plan gratis sí, pagos y coach IA no | V1–V10 |
| 3 | Consentimiento de salud | Casilla explícita, revocable, historial con versión, borrado de datos de salud; sin permiso no se muestran ni se usan | H1–H11 |
| 4 | Stripe: duplicados, simultaneidad, atrasos, reembolsos, disputas | Sesión de pago reutilizada, consulta previa a Stripe, cancelación de la repetida, `pro_bloqueo` | S1–S8, S12–S20, S25–S28 |
| 5 | Sin Pro indefinido | Toda suscripción de Stripe tiene fecha; gracia de 7 días si falla el cobro | S9–S12 |
| 6 | Reconciliación | `bin/reconciliar.php` (con `--solo-comprobar`); si Stripe falla no cambia nada | S21–S24 |
| 7 | Recuperar entrenamientos | Panel con lo no sincronizado: añadir (solo huecos vacíos, mismo ejercicio y bloque), descargar, descartar; «Reintentar ahora» | U1–U9 |
| 8 | Alertas y estado | `alertas.php`, `salud.php`, `bin/vigilar.php`, `bin/alertas.php` | O1–O10 |
| 9 | Bloqueos maliciosos | Marca de dispositivo conocido con cupo propio | X1–X6 |
| 10 | Aislamiento entre usuarios | Pruebas de API, rutinas, exportación, borrado, recuperación, pagos | I1–I8 (y mutación deliberada) |
| 11 | Privacidad al cerrar sesión | Borra lo local de la cuenta, avisa si queda algo sin enviar, las otras pestañas dejan de escribir; textos actualizados | L1–L6 |
| 12 | Preparar pruebas reales | `bin/probar-servicios.php` y `PRUEBAS-SERVICIOS-REALES.md` | T1–T6 |

Las decisiones y sus motivos están en `DECISIONES.md`.

## Cambios que notarán las personas usuarias y quien administra
- Las medidas ya guardadas no se ven hasta autorizarlo en Cuenta (no se borran).
- Las cuentas nuevas deben confirmar el correo para pagar o usar la IA.
- Cerrar sesión limpia los datos locales de esa cuenta.
- Borrar una cuenta que fue cliente de Stripe consulta a Stripe; **si Stripe no responde, no se borra** y se avisa.
- Las copias pasan a llamarse `.json.gz.enc` y **sin la clave no se pueden leer**.

## Resultados
Ejecutado sobre el commit `98559b5`. Después el código de la app no cambia; solo cambió la prueba R8 (ver abajo), y la
batería completa de SQLite se repitió en un clon sin historial de git (evidencia `19`: 108/108 en la fase 1B, salida 0).

| Batería | Entorno | Resultado | Evidencia |
|---|---|---|---|
| `npm test`: estática 11, service worker 4, flujo PHP 14, fase 1 38 + 10 en navegador, fase 1B 108 | SQLite | 185/185, salida 0. M3 omitida (necesita MariaDB) | `13` |
| Fase 1B | MariaDB 10.11 | 109/109, M3 incluida | `14` |
| Fase 1 (38 + 10) y flujo PHP (14) | MariaDB 10.11 | 62/62 | `15` |
| Reversión: código y pruebas de la fase 1 sin modificar sobre el esquema nuevo | SQLite y MariaDB | pasan | `16` |
| Reglas `.htaccess` | Apache local | 45/45 | `17` |
| Sintaxis PHP/JS, `npm audit`, `composer audit`, generados al día | — | sin errores ni avisos de seguridad | `18` |

Las pruebas específicas nuevas se ejecutaron antes de implementar y fallaron (evidencias `01` a `12`). Las de
aislamiento ya pasaban; para comprobar que detectan una fuga se rompió el filtro por usuario a propósito (`11`).

## Pruebas de la fase 1 que se modificaron (y por qué)
Ninguna se eliminó ni se desactivó. Cambiaron porque fijaban el comportamiento anterior:

| Prueba | Cambio | Motivo |
|---|---|---|
| E1, E2, E5 | Aceptan `.json.gz.enc` | Las copias salen cifradas |
| E2 | Pone fecha a los Pro de Stripe sin ella antes de comparar | Restaurar les da una fecha provisional (R12) |
| B4, K7 | Conceden la autorización antes de anotar medidas | Ahora es obligatoria |
| C9 | Espera una sola creación de sesión, no dos con la misma clave | La segunda pulsación reutiliza la sesión |
| C13 | Admite consultas previas a la creación | Se consulta a Stripe antes de cobrar |
| Doble de Stripe de la fase 1 | Devuelve `open` al consultar una sesión | La app ahora la consulta |
| K8 | Espera a que se guarde antes de salir | Salir con algo sin enviar pide confirmación (L2) |
| `e2e-php.js` / `run-php.sh` | Stripe falso local, ruta de clave temporal, copia cifrada | Sin él, la prueba intentaba llamar a `api.stripe.com` (bloqueado por la red; clave ficticia) |

## Fallos míos durante la fase, ya corregidos
| Fallo | Cómo apareció |
|---|---|
| Pagos simultáneos devolvían error en SQLite (consulta sin cerrar) | S2 |
| «Reintentar ahora» quedaba visible siempre (`.btn` anula `hidden`) | U8 |
| Un cliente desconocido para Stripe impedía borrar la cuenta para siempre | al fallar `e2e-php.js`; S26 |
| La nota de la molestia seguía visible tras retirar la autorización | al repasar el texto de privacidad; H11 |
| Faltaba `bin/pro.php` para levantar suspensiones | al cotejar las decisiones; S28 |
| La prueba R8 leía el código antiguo del historial de git, que CI no descarga: **falló en GitHub** aunque pasaba en local | CI; ahora usa una copia fija en `tests/fase1b/app-fase1/` |
| La prueba antigua dejaba una clave de prueba en `claves-rir/` del repositorio (no llegó a git) | `git status`; ahora está en `.gitignore` |

## No verificado
- Stripe real (ni en modo prueba), entrega real de correo, coach IA real.
- Hostinger, su cron y su Apache; MySQL 8 (se probó MariaDB 10.11).
- Móviles físicos, iOS/Safari.
- Carga con muchos usuarios. La reconciliación es secuencial.
- Revisión legal de privacidad, términos y consentimiento.

## Riesgos y pendientes
1. **Legal:** los textos son una base. Los datos de salud y las disputas necesitan revisión profesional antes de abrir al público.
2. La clave de cifrado vive en el mismo servidor: protege copias robadas o filtradas, no un servidor comprometido. Guárdala también fuera.
3. Los datos de salud borrados siguen en las copias de seguridad hasta 14 días.
4. Si alguien adoptó como plan una rutina de la IA y luego borra sus datos de salud, las indicaciones de técnica de ese plan
   adoptado podrían seguir mencionando la molestia (el plan no se modifica).
5. Un equipo que nunca ha entrado en la cuenta sí puede quedar frenado 15 minutos durante un ataque; la salida es recuperar la contraseña.
6. El registro dice si un correo ya tiene cuenta (anterior a esta fase; limitado a 10 intentos por hora).
7. Las cuentas sin confirmar no caducan: alguien podría registrar un correo ajeno (el titular puede recuperarla por correo).
8. El reembolso de un cobro duplicado es manual. Un reembolso hecho en Stripe no cancela la suscripción.
9. Lo pendiente de recuperar vive solo en el navegador (máximo 10 entradas): borrar los datos del navegador lo pierde.
10. Las alertas llegan por correo: si el correo falla, hay que mirar `bin/alertas.php`. Conviene un monitor externo sobre `salud.php`.
11. Accesibilidad (anterior a esta fase, sin cambiar): en varias páginas PHP el enlace «saltar» apunta a `#main`, que no existe.
12. El repositorio es público y el PR #3 sigue abierto e incluye este trabajo.

## Entrega y reversión
- Archivos cambiados: `ARCHIVOS-MODIFICADOS.md`. Migraciones: `forja-app/bin/migrar.php` y `forja-app/migracion-fase1b.sql`.
- Instalación y reversión: `INSTALACION-Y-REVERSION.md`. Punto de partida: commit `65c18c6`.
