# Fase 3 · Decisiones y límites conocidos

## Decisiones
- **Regla de dolor única** (`tools/seguridad.json`): detener y consultar; sin umbrales.
- **Historial:** tope por cuenta configurable (50 000), lectura por páginas, rechazos explícitos que el dispositivo conserva.
- **Conflictos:** combinación a tres bandas por campo; si chocan no se pisa y la persona elige. Un cliente antiguo (sin
  base) mantiene «gana el último».
- **Consentimiento del coach aparte** (`coach`, versión 1). Retirarlo corta el envío y conserva la conversación; borrar
  datos de salud o de recuperación borra la conversación entera y las notas que los mencionen.
- **Modelo:** se conserva `claude-opus-5-5`. Con `ia_fallbacks` activado, un rechazo por seguridad se reintenta en otro
  modelo de Anthropic (puede tener otro precio). Ponlo en `false` para desactivarlo.

## Límites conocidos
- **La API real de Anthropic no se ha llamado nunca**: solo un servidor falso local. El SDK envía la clave como
  `Authorization: Bearer`; falta confirmarlo con una clave real (`php bin/probar-servicios.php`).
- Los filtros de dolor, fármacos, urgencias y recuperación son patrones de texto: habrá falsos positivos y negativos.
- Los reintentos ante errores de red (`ia_reintentos`, 1) pueden cobrarse dos veces en el proveedor.
- Una consulta puede tardar hasta `ia_timeout` (90 s) y ocupa un proceso PHP; el hosting puede cortar antes.
- Los ajustes de rutina y los planes adoptados siguen siendo «gana el último» entre dispositivos.
- Las mediciones corporales siguen limitadas a las 150 más recientes.
- El coach no existe en el artefacto ni en la versión de Vercel (no tienen servidor).
- En el menú conviven «Chat» (nuevo) y «Coach IA» (generador de rutinas).
- SQLite no aplica los borrados en cascada; se comprobaron en MariaDB.
- El texto de autorización y el de privacidad necesitan revisión de un abogado. No se declara cumplimiento de ninguna norma.
- Sin probar: Hostinger, móviles físicos, iPhone, Stripe real, correo real.
