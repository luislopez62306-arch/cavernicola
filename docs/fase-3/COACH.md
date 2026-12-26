# Coach conversacional (3A) y control de consumo (3B)

## Piezas
- `src/coach_contexto.php` — arma en el servidor lo que puede ver la IA.
- `src/coach.php` — una intervención (mensaje, análisis semanal, explicación) y las acciones de memoria/propuestas.
- `public/api/coach.php` — sesión, CSRF, 40 peticiones por minuto.
- `public/assets/coach.js` — chat (escrito a mano, solo app PHP; pinta todo como texto).
- `src/ia_consumo.php` — única puerta a la IA (`ia_consultar`); `src/ia_proveedor.php` — llamada a la API.

## Qué decide el código y qué la IA
| Código | IA |
|--------|----|
| Cifras de la semana (del registro) | Comentarlas |
| Cargas (motor de la 2A) y su explicación base | Explicarla con otras palabras |
| Qué cambios de rutina son válidos y el texto de cada propuesta | Sugerirlos |
| Aplicar (solo al pulsar «Aplicar») | — |
| Urgencias, fármacos, dolor sin autorización: no se llama a la IA | — |

## Contexto
Sale de la base de datos: últimas 600 sesiones para las cifras, 20 ejercicios × 4 sesiones para la IA. Del navegador
solo se acepta la rutina en pantalla (forma y rangos validados; nombres de catálogo impuestos) y, del contrato
`window.forjaInforme()` v1, el estado, un 1RM compatible con el registro y la constancia en números. No se envían
nombre, correo ni medidas. Sin autorización de salud o recuperación no viaja lo que hable de ellas.

## Propuestas
Máximo 3. Series 1–6 (cambio de ±2; +1 como mucho a principiantes; ninguna subida en un ejercicio con molestia
marcada), repeticiones entre 5 y 30, o cambiar por la alternativa ya prevista. Se aplican por el mismo camino que
«Ajustar», solo si el ejercicio sigue en esa posición.

## Protección contra instrucciones maliciosas
El contexto va en un bloque `<datos>` que nadie puede cerrar (se sustituyen `<` `>`), el modelo no tiene herramientas,
la salida tiene esquema fijo y se vuelve a validar, se quitan enlaces y etiquetas y se impone la regla de dolor. Nada
de esto garantiza que un modelo no escriba algo inadecuado: los filtros son por patrones.

## Sin IA
Sin clave, sin Pro, sin correo confirmado, sin autorización, sin cupo, con el interruptor apagado o ante un error, el
coach contesta con reglas: resumen de la semana, explicación de la sugerencia y RIR. No es una conversación libre.

## Consumo
Reserva transaccional antes de llamar (cerrojo único en la base), idempotencia por clave de envío, límites por persona
(30/día, 300/mes, 600 000 tokens/mes) y globales (1000/día, 20 M tokens/mes), 1 consulta simultánea por persona y 5 en
la web, reservas que caducan, respuestas guardadas 24 h. Todo se ajusta en `config.php`. Los límites de «consultas»
son comunes a rutinas y chat. Interruptor: `php bin/ia.php apagar|encender|estado` o `ia_activa => false`.

El tope de tokens no es un tope en dinero: depende del precio del modelo. Pon además un límite de gasto en la consola
de Anthropic.

## Para acoplar el Coach Kit
Debe usar `ia_consultar()` (no llamar a la API por su cuenta), tomar el contexto de `coach_contexto()` y pasar sus
propuestas por `coach_validar_propuestas()`.
