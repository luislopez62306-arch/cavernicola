# Fase 2A · Informe técnico

No se desplegó nada, no se contrató ningún servicio, no se pidieron claves ni hubo cobros. Datos de prueba ficticios.

## 1. Defecto corregido: `rutina_sin_salud`
Los textos derivados de una molestia no se borraban (recorrido por referencia sobre una copia temporal). Corregido junto
con las rutinas adoptadas, las copias del historial, el generador del navegador y los cambios pendientes en otros
dispositivos. Detalle en `AUDITORIA.md`; evidencias 01 (1 de 8) y 02 (10 de 10).

## 2. Qué se implementó
| # | Pedido | Dónde se ve |
|---|---|---|
| 1–3 | Progresión de cargas, doble progresión, subir/mantener/bajar con explicación | Tarjeta «Sugerencia» de cada ejercicio |
| 4 | Estancamiento (≥4 sesiones comparables) | Tarjeta y «Progreso → Estancamiento» |
| 5 | Fatiga y recuperación | «Sueño, agujetas y cansancio» y «Recuperación estimada» |
| 6 | Descarga conservadora | Aviso en Progreso; se acepta o se pospone |
| 7–8 | Volumen semanal, directo e indirecto | Barras de volumen |
| 9–10 | Récords y e1RM con sus límites | Récords e «Historial por ejercicio» |
| 11 | Experiencia, disponibilidad y equipo | «Ajustes del entrenador», sustituciones y generador |
| 12 | Constancia | «Tu constancia» |
| 13 | Identificadores estables | Catálogo de 99 ejercicios y tabla `entrenos` |
| 14–15 | Explicaciones; aceptar, cambiar o rechazar | «Cómo se calculó» y botones de la tarjeta |

El motor (`tools/motor.js`) está separado de la interfaz, funciona sin APIs y prepara un informe sin datos personales
para un futuro coach (`MOTOR.md`).

## 3. Seguridad del entrenamiento
| Requisito | Cómo se cumple | Prueba |
|---|---|---|
| No diagnosticar ni entrenar con dolor | «Me molesta» detiene el ejercicio y remite a un profesional | M11, A6 |
| Recuperación no es una medición | Aviso fijo en pantalla e informe | M19, A7 |
| Nada sube sin confirmación | Los campos nunca se rellenan; la subida aparece solo al aceptarla | A2 |
| Prudencia con principiantes | Dos sesiones antes de subir; descarga más exigente | M10, A15 |
| Sin datos de salud sin permiso | Autorización propia; el servidor los descarta y no los entrega | G, H, A6, A7 |
| Sin referencias inventadas | Los umbrales se declaran como decisiones de diseño | `MOTOR.md` |

## 4. Pruebas ejecutadas (código final)
| Qué | Resultado | Evidencia |
|---|---|---|
| `npm test`, SQLite (estático, PWA, PHP, fases 1, 1B y 2A) | Todo pasa: 38 + 10 · 108 · motor 25 · 2A 40 (1 solo MariaDB) | 08 |
| Versión estática con el motor | 6/6 | 08 |
| MariaDB 10.11 (PHP, fases 1, 1B y 2A) | 38 + 10 · 109 · motor 25 · 2A 41 | 16 |
| Código de la 1B sobre el esquema nuevo | Sus pruebas pasan en SQLite y MariaDB | 09 |
| Copias entre versiones | 2A lee las de 1B; 1B rechaza las de 2A sin tocar la base | 10 |
| Reglas de acceso en Apache real | 45/45 | 11 |
| Sintaxis, dependencias, archivos generados al día | Sin errores; `npm audit` 0 | 12 |

Casos pedidos: datos incompletos e inválidos (M, A14, A19, A20), cambios de rutina (A4, A5, A13, A18), principiante y
avanzado (A15), estancamiento (M16, M24, A10), recuperación y descarga (A7, A9).

## 5. Fallos míos detectados y corregidos durante la fase
- La tarjeta decía «sube» y «estancado» a la vez al llegar al tope del rango.
- Cambiar un ejercicio atribuía a la alternativa los registros anteriores a la 2A.
- Importar un archivo con el historial mal formado fallaba con un mensaje engañoso.
- Una serie sin peso contaba como 0 kg; un registro sin nombre salía en blanco.
- Los ajustes no preseleccionaban el generador al volver a abrir la app.
- Un consejo antiguo proponía saltos de 2,5–5 kg, más agresivos que el motor.
- Dos pruebas de la fase 1 (K1, K5) fallaron al añadir el campo RIR: buscaban el peso por posición. Se cambió solo ese
  selector en `tests/fase1/cliente.js` para buscarlo por su etiqueta; lo que comprueban no cambia.

## 6. No verificado
Hosting real (Hostinger), móviles físicos e iPhone, la versión de artefacto dentro de claude.ai (no se ha vuelto a
publicar), el coach IA, Stripe y el correo reales. Las recomendaciones **no** se han validado con un entrenador ni con
uso real: las pruebas confirman que las reglas hacen lo descrito, no que sean las óptimas.

## 7. Riesgos y pendientes
Ver `DECISIONES.md`: texto de la autorización nueva sin revisión profesional, «¿Cómo llegas hoy?» fuera de ella,
tope de 5000 registros sin aviso y límites de la versión de artefacto. Ninguna parte declara cumplimiento legal.
