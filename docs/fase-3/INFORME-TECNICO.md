# Fase 3 · Informe técnico

No se desplegó nada, no se contrató ningún servicio, no se pidieron claves ni se hizo ningún cobro. Datos ficticios.
Copia previa: etiqueta `respaldo-antes-fase-3` (commit `09c37d3`) y archivo aparte.

## Alcance
| Bloque | Estado | Pruebas (`tests/fase3/`) |
|--------|--------|---------|
| 2B-1 Regla de dolor y generador | Hecho | P1–P4 |
| 2B-2 Historial sin límite silencioso | Hecho | H1–H9 |
| 2B-3 Cansancio y agujetas bajo consentimiento | Hecho | C1–C6 |
| 2B-4 Conflictos entre dispositivos | Hecho | M1–M9 |
| 2B-5 Revocación y pendientes | Verificado | C7–C8 |
| 3B Control de consumo | Hecho, con proveedor simulado | U1–U14 |
| 3A Coach conversacional | Hecho, con proveedor simulado | K1–K14, W1–W4 |
| Coach Kit de ChatGPT | **No recibido, no integrado** | — |
| 4A móvil y 5A panel administrativo | **No hechos** (definidos en el prompt que no llegó) | — |

## Resultados
| Ejecución | Resultado | Evidencia |
|-----------|-----------|-----------|
| `npm test` en clon limpio (SQLite) | 38 + 10 navegador + 108 + 25 motor + 40 + 4 + 58: todo pasa | `evidencias/02-suite-sqlite.txt` |
| Las mismas suites en MariaDB 10.11 | 38 + 10 + 109 + 25 + 41 + 4 + 58 y flujo PHP: todo pasa | `evidencias/03-suite-mariadb.txt` |
| Reglas de acceso en Apache | 45/45 | `evidencias/apache.txt` |
| Migración desde la 2A (`migrar.php` y SQL) | Columnas iguales a `schema.sql`; repetible | `evidencias/migracion.txt` |
| Código 2A sobre la base nueva | 25 + 41 pasan | `evidencias/reversion.txt` |
| Copias entre versiones | La 3 restaura las de la 2A; la 2A rechaza las de la 3 sin tocar la base | `evidencias/copias-entre-versiones.txt` |
| `php -l`, `composer audit`, `npm audit`, generados | Sin errores ni avisos | `evidencias/comprobaciones.txt` |
| CI de GitHub | En verde sobre el código probado | — |

## Fallos encontrados durante el trabajo (ya corregidos)
- La primera ejecución completa falló: `bin/probar-servicios.php ia` seguía llamando a la IA como antes
  (`evidencias/01-suite-sqlite-primera-con-fallo.txt`).
- El servidor convertía `-5` en `5`; combinado con los conflictos nuevos, el valor llegaba al historial del dispositivo.
- El coach habría enviado nombres de rutina y motivos sobre salud sin autorización (detectado por K14 antes de publicar).
- Las respuestas de IA guardadas solo caducaban si la misma persona volvía a consultar.

## Cambios en pruebas anteriores
Solo dos: `tests/run-fase1b.sh` (URL del proveedor falso y uso de `vendor/` real en la fase 3) y
`tests/fase1b/servicios.js` (el doble de la librería imita la interfaz nueva y devuelve una rutina con un ejercicio).

## Qué no está verificado
La API real de Anthropic, Hostinger, móviles físicos, iPhone, Stripe y correo reales. Las pruebas del coach demuestran
qué se envía y cómo se trata la respuesta, **no la calidad de lo que contestará un modelo real**. Las reglas de
entrenamiento no las ha validado un entrenador ni los textos legales un abogado.

Documentos: `AUDITORIA.md`, `COACH.md`, `DECISIONES.md`, `INSTALACION-Y-REVERSION.md`, `ARCHIVOS-MODIFICADOS.md`.
