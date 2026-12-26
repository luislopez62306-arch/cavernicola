# Motor de entrenamiento

`tools/motor.js` (reglas y cálculos, sin DOM, sin red, sin reloj propio) + `tools/ejercicios.json` (catálogo).
`tools/build.py` inserta ambos en la app; las pruebas los cargan en Node. **Es la única fuente de estas reglas**:
no se editan `app.js` ni los HTML generados. La interfaz está aparte, en `tools/motor-ui.js`.

```js
const MOTOR = require('./tools/motor.js')(require('./tools/ejercicios.json'));
```

## Datos
- **Catálogo:** `{id, nombre, musculo, equipo, tipo, alias[], indirectos[], carga, sustituye}`. El `id` no cambia aunque
  el ejercicio cambie de día, de posición o de rutina. Un nombre desconocido recibe `x-…` derivado del nombre.
- **Serie anotada:** `{kg, r, rir?, ok, f?, ej?}`. Válida: repeticiones 1–100, peso 0–500 kg (0 solo en corporales y
  asistidos), RIR 0–10 opcional. Lo que no cumple no entra en ningún cálculo.
- **Entrada de historial:** `{ej, n, m, f, w, b, d, obj, np, dl, c, s:[[kg, reps, rir|null]]}`, clave
  `ejercicio|fecha|día`. Los registros sin fecha (anteriores a la 2A) usan `ejercicio|L<huella>.<semana>|día`.

## Reglas de `recomendar`
Doble progresión sobre el rango de cada ejercicio. Cuenta las series con al menos el 95 % del peso máximo de la sesión
e ignora las descargas.

| Situación (última sesión) | Resultado |
|---|---|
| Molestia marcada | `parar`: no hacerlo; consultar si sigue. Sin diagnóstico ni carga |
| Ejercicio combinado | `sin_carga` |
| Sin historial y con una marca del bloque anterior | `estimar` (peso prudente, redondeado hacia abajo) |
| Sin historial | `sin_datos` |
| Semana de descarga | `descarga`: ~90 % |
| Todas las series en el tope del rango con el RIR pedido (o muy sobradas) | `subir` un paso |
| Lo anterior, pero cansancio marcado, principiante con una sola sesión así o salto de peso >10 % | `mantener` |
| Último peso >1,5 veces el anterior | `mantener` (puede ser un error al escribir) |
| Más de 2 repeticiones bajo el rango, o bajo el rango dos veces | `bajar` (~7 %) |
| Resto | `mantener` y sumar una repetición |

Pasos: mancuernas 1 kg (<10 kg) o 2 kg; resto 1,25 kg (<40 kg) o 2,5 kg. En asistidos, «subir» es quitar ayuda.
Cada resultado trae `motivo`, `detalle[]` y `confianza` (baja <3 sesiones, media <6, alta). La confianza solo refleja
cuántas sesiones hay.

La interfaz **no rellena campos**. La persona acepta, cambia o rechaza; una subida no aparece en el campo de peso hasta
aceptarla. La decisión vale hasta que hay una sesión nueva.

## Otras funciones
| Función | Criterio |
|---|---|
| `estancamiento` | Mínimo 4 sesiones con el mismo rango, sin descarga ni cansancio; las 3 últimas no superan en >0,5 % a las anteriores. Llegar al tope del rango no cuenta como estancarse |
| `records` | Cada mejora de e1RM o de peso; en asistidos, menos ayuda. Las descargas no cuentan |
| `recuperacion` | Media de sueño, agujetas y cansancio de 7 días, más caídas de rendimiento >5 %. Es una **estimación**, no una medición |
| `descarga` | Sugiere solo con dos señales distintas (respuestas, caídas, estancamientos); más exigente para principiantes; rechazarla la silencia 7 días. Nunca se aplica sola |
| `volumen` | Directas: músculos de la etiqueta. Indirectas: según catálogo, contadas aparte |
| `adherencia` | Días con alguna serie marcada en 4 semanas frente a los días disponibles; racha de semanas |
| `disponible` / `sustituto` | Equipo marcado; propone otro ejercicio del mismo músculo principal o nada |
| `e1rm` | Epley con repeticiones limitadas a 15. Aproximación |

Los umbrales son **decisiones de diseño prudentes**, no resultados de un estudio; no se citan referencias.

## Contrato para un coach con IA (futuro)
`window.forjaInforme()` devuelve `{version:1, fecha, nivel, dias_por_semana, ejercicios:[{id, nombre, sesiones, ultima,
mejor_1rm_estimado, estado}], adherencia, recuperacion|null, limitaciones[]}`. Sin nombre, correo, medidas ni notas;
`recuperacion` es `null` sin autorización. Hoy **no se envía a ningún sitio**. Si se conecta una IA, sus propuestas
deben pasar por la misma confirmación que las del motor y no sustituir sus reglas de seguridad.
