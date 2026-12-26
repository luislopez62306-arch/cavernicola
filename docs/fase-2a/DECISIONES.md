# Decisiones y límites

## Decisiones
1. **Reglas fijas y explicables**, sin IA ni servicios externos. Mismos datos, mismo resultado.
2. **Nada se aplica solo:** cargas, descargas y sustituciones necesitan un gesto de la persona.
3. **Historial aparte del registro** (tabla `entrenos`): el registro semanal se sigue vaciando como antes; el historial no.
4. **El historial se combina, no se reemplaza:** un reinicio en otro dispositivo no descarta las sesiones hechas sin conexión.
5. **Datos de recuperación con su propia autorización** (distinta de la de medidas), revocable y borrable en Cuenta.
   Sin ella, «Me molesta» avisa y quita la carga durante la visita, pero no se guarda.
6. **Las indirectas no se suman** a las directas: no hay una equivalencia fiable.
7. **Una sola fórmula de e1RM**; la calculadora puede dar un número algo distinto al de antes.

## Límites conocidos
- Las recomendaciones dependen de lo que se anota. Sin RIR, el motor solo puede mirar repeticiones.
- No conoce la técnica, el rango de movimiento, el sueño real ni la nutrición.
- El catálogo clasifica a mano músculos indirectos y equipo; puede haber discrepancias. Un ejercicio escrito por la
  persona o generado por la IA que no esté en el catálogo no tiene equipo ni indirectos.
- No todo ejercicio tiene sustituto para cualquier combinación de equipo; la tarjeta lo dice.
- La edición simultánea **de la misma serie** en dos dispositivos sigue como en la 1B: gana el último envío.
- El historial admite 5000 registros por cuenta; más allá no se añaden y **la app no avisa** (a 40 por semana, unos 2 años).
- En la versión de artefacto de Claude, el historial se guarda en un documento con los 600 registros más recientes, y un
  registro borrado en un dispositivo puede volver desde la copia local de otro. No probado dentro de claude.ai.
- Cambiar el equipo no reescribe la rutina ya adoptada: se ofrece la sustitución ejercicio por ejercicio.
- Aceptar una descarga lleva a la semana 6 del bloque; las semanas intermedias quedan sin hacer.

## Pendiente de revisión
- **Textos de la autorización de recuperación:** requieren revisión profesional. No se declara cumplimiento legal.
- **«¿Cómo llegas hoy?»** (anterior a la 2A) guarda «Cansado o con agujetas» **sin** la autorización nueva. No se cambió
  para no alterar una función existente; conviene decidir si debe quedar bajo ella.
- Los umbrales del motor deberían revisarlos un entrenador y validarse con uso real.
