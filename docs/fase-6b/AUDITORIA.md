# Auditoría del entrenamiento

Medido sobre el código entregado en la fase 4-5 (`20543e8`). Los programas de medida y sus salidas están en
`evidencias/auditoria/` y se pueden repetir. Los criterios (90 minutos, 70 % de espalda, 20 series de glúteo) son
decisiones de esta revisión, no umbrales científicos.

## Lo que se encontró
| Problema | Medida | Qué se hizo |
|---|---|---|
| Finalizadores FST-7 fuera del volumen | 144 de 288 rutinas de la app (hasta 28 series de más por semana); 48 de 72 en el servidor | FST-7 solo si la persona lo activa, desde nivel avanzado, y sus siete series cuentan |
| Límite de ejercicios que quita trabajo sin decirlo | 12 rutinas perdían 48 series; otras 28 no colocaban 72 series presupuestadas | Lo que no cabe se avisa con nombre y cifras («bíceps, 6 de 8») |
| Técnicas avanzadas automáticas | 192 de 288 rutinas | Apagadas de partida; nunca en principiantes ni en ejercicios de riesgo |
| Sesiones larguísimas | 187 de 288 con alguna sesión de más de 90 min (máx. 132 estimados) | La persona elige 30–90 min y la rutina se ajusta |
| Volumen excesivo | Hasta 25 series directas en un músculo; 37 rutinas con más de 20 de glúteo | Máximos semanales por nivel, comprobados |
| Desequilibrio | 22 rutinas con espalda por debajo del 70 % del pecho | Se comprueba tracción frente a empuje; el objetivo de espalda es al menos el 80 % del de pecho |
| Sustituciones imposibles | Solo mancuernas: 212 de 2183 ejercicios y 959 alternativas; solo cuerpo: 1216 y 1890 | Cada ejercicio declara lo que necesita; en las 2880 rutinas medidas no queda ninguno imposible |
| Reglas distintas según quién genera | App, servidor e IA tenían números diferentes; el servidor no ponía abdomen | Un solo archivo de reglas (`tools/reglas.json`) para los tres |
| Faltaban opciones | Sin 2 días, sin duración, una sola prioridad, sin equipo en el servidor | Añadidas en los dos formularios |
| Atribución sin comprobar | «Estilo Charro Lomelí» se basaba en fragmentos de búsqueda | Las rutinas nuevas no citan a nadie. El plan original conserva su texto; ver `PENDIENTES.md` |

## Plan original de 6 días
Series directas por semana (indirectas entre paréntesis): dorsal 23 (+4), hombros 21 (+30), cuádriceps 19, pecho 17,
tríceps 15 (+20), glúteo 15 (+9), bíceps 12 (+20), pantorrillas 8, trapecio 7 (+15), femoral 7 (+14), abdomen 6 (+4).
Además, los días 4 y 5 terminan con siete series de FST-7 y el 2 con un drop set que no se contaban. **No se modificó**:
pediste conservar las rutinas anteriores. Dorsal y hombros superan el máximo que usamos para nivel intermedio (18 y 16) y,
por poco, el de avanzado (22 y 20). La comparación con cualquier programa nuevo lo muestra antes de cambiar.

## Después, con los mismos criterios
2880 rutinas nuevas (480 perfiles por seis equipos), en `evidencias/auditoria/despues.txt`:
* Ningún ejercicio ni alternativa imposible, ninguna técnica sin pedir, ninguna sesión que pase del tiempo elegido sin aviso
  y todas pasan la validación de volumen, equilibrio y nivel.
* **Lo que queda.** Entre 50 y 61 de 480 rutinas por equipo tienen aún la espalda por debajo del 70 % del pecho, casi todas
  con el pecho como prioridad y sesiones de 45 minutos. La tracción total frente al empuje sí cumple y la rutina avisa de lo
  que falta. Los perfiles no son los mismos que los de «antes», así que los porcentajes no se comparan uno a uno.
* Con solo el peso corporal, sin barra de dominadas, no hay con qué entrenar dorsal ni bíceps: la rutina lo dice.
  En 39 de esos perfiles de 5 o 6 días sale algún día menos, también con aviso.
