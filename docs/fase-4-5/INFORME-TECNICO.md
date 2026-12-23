# Fases 3C a 6A · Informe técnico

No se desplegó nada, no se contrató ningún servicio, no se pidieron claves y no hubo cobros. Stripe y la
API de Anthropic se probaron con servidores falsos locales y datos ficticios.

## 3C · Cierre técnico del entrenador
| Pedido | Hecho | Pruebas |
|---|---|---|
| Sin cambio de modelo por rechazos | Se quitó el respaldo automático; el rechazo se registra con su consumo, se explica y no se repite | D2, D3, U13 |
| Reintentos y cobros dobles | Sin reintentos automáticos; envíos repetidos o caducados no vuelven a llamar | D1, D10 |
| Presupuesto en dinero | Por persona y global al mes, con tarifas tuyas, reserva del peor caso y ajuste a lo real; sin tarifa no llama | D4–D6, D11 |
| Estimado / confirmado / desconocido | Campo de certeza y `bin/ia.php desconocidos` / `conciliar` | D7 |
| Caducidad con llamada activa | La reserva dura al menos la espera máxima + 60 s; una respuesta tardía registra lo real | D8, D9 |
| Sincronización de ajustes | Fusión campo a campo; el choque se pregunta | J1–J6 |
| Límite silencioso de mediciones | Tabla propia, páginas y tope explícito con aviso | Y1–Y7 |
| Chat y generación unificados | Un solo «Coach» con pestañas «Conversar» y «Crear rutina» | Z1 |
| Alternativa sin API | Las reglas siguen respondiendo y generando | fase 3 |

No hay precios ni modelos nuevos en el código.

## 4A · Sistema de diseño
`docs/diseno/SISTEMA.md` (auditoría previa, variables, tipografía, componentes). Pruebas X1–X6.
Las capturas de antes no se incluyen; las de ahora están en `capturas/`.

## 4B · Experiencia de usuario
| # | Punto | Estado |
|---|---|---|
| 1 | Onboarding | Tres primeros pasos en «Hoy» (cuestionario, revisar plan, primera serie). No es un asistente paso a paso |
| 2, 3 | «Hoy» y barra inferior | Nuevos (E1, E2, E14) |
| 4, 5 | Modo enfocado y registro rápido | Nuevos (E2, E3, E13) |
| 6 | Temporizador de descanso | Ya existía; se recolocó para no tapar la barra |
| 7 | Historial de ejercicios | Ya existía; ahora también en la ficha de la biblioteca (E5) |
| 8, 9 | Progreso y gráficas | Se conserva la de volumen; nueva de fuerza estimada (1RM) |
| 10–12 | Calendario, biblioteca, recomendaciones | Nuevos (E5–E7); sin imágenes ni vídeo |
| 13 | Coach | El de la fase 3, con pestañas |
| 14 | Perfil y preferencias | Cuestionario y ajustes existentes, reunidos en «Más» (E9) |
| 15 | Suscripción | Ver 6A |
| 16 | Sin conexión | Aviso visible (E8); el guardado sin red ya existía |
| 17 | Accesibilidad y teclado | axe (WCAG AA) y foco al navegar (E10, G11, N11, V7) |

No se quitó ninguna función: «Más → Ver todo en una sola página» recupera la vista anterior.

## 4C · Retención
Rachas semanales, logros, meta semanal y de peso, resumen de la semana, aviso de récord, recordatorios
opcionales (archivo de calendario) y adherencia de 8 semanas. Una semana vacía no rompe la racha y tras 6 días
seguidos se sugiere descansar. Pruebas G1–G11.

## 5A y 5B · Administración y operaciones
* `admin.php`: resumen, usuarios, cobros, IA, sistema, incidencias y registro. Permiso solo por consola
  (`bin/admin.php`); 404 a los demás; CSRF, límite de cambios, paginación y registro de acciones. N1–N11.
* No muestra entrenamientos, notas, conversaciones, medidas ni molestias (N9).
* Tablas nuevas: `admins`, `admin_auditoria`, `actividad`, `pagos`, `cuotas`, `incidencias`; entran en las
  copias (O4). Incidencias, alertas, salud y configuración sin claves: O1–O3.
* Manuales: `MANUAL-ADMINISTRACION.md` y `RECUPERACION.md`. Los pasos del manual de recuperación no se han
  ensayado en un hosting.

## 6A · Preparación comercial
Comparación de planes (`planes.php`), precio y moneda configurables sin fijar, cancelar y reactivar al final
del periodo, aviso de cobro fallido con acceso al portal, e ingresos confirmados desde avisos firmados.
Pruebas V1–V7 con Stripe simulado. Evento nuevo del webhook: `invoice.payment_failed`.
Para las pruebas reales: `php bin/probar-servicios.php stripe` con claves de prueba
(`docs/fase-1b/PRUEBAS-SERVICIOS-REALES.md`).

## Evidencias
| Archivo | Qué es |
|---|---|
| `evidencias/suite-sqlite.txt` | `npm test` completo en un clon limpio (commit `f82250e`) |
| `evidencias/suite-mariadb.txt` | Las mismas baterías PHP sobre MariaDB |
| `evidencias/apache.txt` | Reglas de acceso en un Apache real |
| `evidencias/migracion.txt` | `migracion-fase4.sql` y `migrar.php` sobre una base de la fase 3 |
| `evidencias/reversion.txt` | Pruebas del código de la fase 3 sobre la base nueva |
| `evidencias/copias-entre-versiones.txt` | Restaurar copias entre la fase 3 y esta versión |
| `evidencias/anchos.txt` | Ninguna pantalla capturada se desplaza en horizontal en los cinco anchos |
| `capturas/` (solo en el ZIP) | Pantallas a 320, 375, 390, 430 y 1280 px, en oscuro y claro, con datos ficticios |

Después de `f82250e` hubo un arreglo de estilos a 320 px (botón «Como la anterior») y de versiones de caché;
GitHub ejecuta `npm test` sobre cada commit de la rama.

A 320 px las capturas del calendario muestran el nombre del mes en inglés dentro del selector: es el selector
nativo del navegador de pruebas, que está en inglés.

## Cambios en pruebas de fases anteriores
Se modificaron porque cambió el comportamiento pedido, no para ocultar fallos:
* La interfaz ahora muestra una vista cada vez. Las pruebas antiguas activan «ver todo en una página»
  (`ui-vista-completa`); las nuevas usan las vistas.
* Las mediciones se comprueban en su tabla en lugar de dentro del plan.
* U13 exige que **no** se pida respaldo de modelo (antes lo contrario).
* La lista de eventos del webhook incluye `invoice.payment_failed`, y el Stripe falso aplica
  `cancel_at_period_end`.

## Errores propios encontrados y corregidos
* Un nombre repetido entre dos archivos rompía la sincronización de mediciones (Y7 lo detectó).
* Los avisos de la cuenta quedaban ocultos en la vista nueva; en el modo enfocado las series quedaban fuera de
  pantalla en móvil.
* En el panel, texto ilegible en tema claro y tablas cortadas en móvil; en planes, la columna Pro cortada.
* A 320 px, el texto de «Como la anterior» tocaba los bordes: una regla anulaba a la de pantallas estrechas.

## Límites
Ver `PENDIENTES.md`. axe detecta solo parte de los problemas de accesibilidad. No hay revisión legal ni se
declara cumplimiento de ninguna norma. El artefacto de claude.ai no se actualizó.
