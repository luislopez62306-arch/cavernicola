# Fase 2A · Qué había antes (versión 65d26dc)

| Función pedida | Antes de la 2A | Qué se hizo |
|---|---|---|
| Progresión de cargas | Una regla: si se llegó al tope de repeticiones la semana anterior, +1,25 o +2,5 kg. No usaba RIR, historial ni nivel | Se sustituyó por el motor |
| Arranque de bloque | Estimación desde la mejor serie del bloque anterior | Se conserva como caso «estimar» del motor |
| e1RM | Epley en récords; la calculadora promediaba Epley y Brzycki (dos resultados distintos) | Una sola fórmula (Epley) en todo |
| Récords | Solo del registro actual, por nombre: al empezar un bloque se perdían | Historial completo por identificador |
| Volumen semanal | Series directas por músculo | Se añadieron las indirectas, aparte |
| «¿Cómo llegas hoy?» | Ajusta series y RIR de la sesión | Se conserva; el motor lo tiene en cuenta |
| Descarga | Semana 6 fija | Se conserva; se añadió una sugerencia que hay que aceptar |
| Identificadores de ejercicio | No había: registro por día, posición y serie | Catálogo de 99 ejercicios con identificador |
| Estancamiento, recuperación, adherencia, equipamiento | No existían | Nuevos |

No se duplicó nada: los récords, el volumen, la calculadora y la sugerencia anterior pasan ahora por `tools/motor.js`.

## Defecto corregido antes de empezar: `rutina_sin_salud`
`foreach (($d['dias'] ?? []) as &$dia)` recorría por referencia una copia temporal, así que los textos derivados de una
molestia **no se borraban**. Al reproducirlo aparecieron otros huecos relacionados:
- la rutina adoptada (`custom`) y las copias del historial de progreso conservaban las indicaciones de la molestia;
- el generador del navegador adaptaba por molestia sin autorización;
- un dispositivo con cambios pendientes podía volver a subir datos ya borrados.

Evidencias: `01-salud-antes.txt` (1 de 8 pasaba) y `02-salud-despues.txt` (10 de 10).
Los **nombres** de ejercicios elegidos por una molestia se conservan (son el plan de la persona; el nombre no dice por qué).
