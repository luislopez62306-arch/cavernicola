# Chatbot WhatsApp — Clínica de Belleza By Leslye

Recepcionista virtual para WhatsApp. Contesta dudas y precios, pide la cita y pasa la conversación a recepción cuando hace falta. La especificación completa está en [`docs/especificacion.md`](docs/especificacion.md).

**Stack:** Node.js + TypeScript, PostgreSQL (Railway), Claude Haiku 5.5 (Anthropic) y Zernio para WhatsApp.

## Cómo funciona

1. **Zernio → `POST /webhooks/zernio`.** Cada mensaje se guarda una sola vez, aunque el webhook llegue repetido.
2. **Espera de 5 segundos.** Si la clienta manda varios mensajes seguidos, el bot los junta y contesta **una sola vez**.
3. **Claude** responde con el prompt de la clínica y puede usar 5 herramientas: etapa CRM, pedir cita, reagendar, pasar a humano y opinión después del servicio.
4. **Pausa automática.** El bot deja de contestar cuando:
   - alguien de la clínica escribe desde el WhatsApp,
   - pasa la conversación a recepción (queja, duda médica, precio sin confirmar),
   - la clienta pide cita y recepción tiene que revisar Fresha,
   - o llega un comprobante de anticipo.
5. **Envíos programados** (revisa cada minuto, en horario de Mazatlán):

   | Envío | Cuándo |
   |---|---|
   | Aviso de que el horario se libera pronto | A los 45 min sin anticipo |
   | Liberar el horario | A los 60 min sin anticipo |
   | Seguimiento de precio (texto libre) | A las 22 h |
   | Seguimiento de precio (plantilla) | A los 4 días |
   | Recordatorio de cita | 24 h antes |
   | Seguimiento después del servicio | Al día siguiente, 11:00 a. m. |

### Botones de recepción

Las rutas `/admin/*` requieren `Authorization: Bearer <ADMIN_API_TOKEN>`.

| Ruta | Qué hace |
|---|---|
| `GET /admin/appointments?status=pending_agenda_check` | Citas pendientes de revisar |
| `GET /admin/conversations/paused` | Conversaciones donde el bot está callado |
| `POST /admin/appointments/:id/approve-slot` con `{"scheduled_at": "2026-12-10T16:00:00-07:00"}` | Hay lugar en Fresha. Manda el horario y los datos bancarios, y aparta el horario 1 hora. |
| `POST /admin/appointments/:id/verify-deposit` con `{"verified_by":"Leslye"}` | El depósito ya está verificado. Confirma la cita y programa el recordatorio. |
| `POST /admin/appointments/:id/complete` | El servicio ya se hizo. Programa el seguimiento. |
| `POST /admin/conversations/:id/resume-bot` | El bot vuelve a contestar en esa conversación. |

## Correrlo en tu computadora

```bash
npm install
cp .env.example .env              # llena DATABASE_URL y ANTHROPIC_API_KEY
npm run migrate                   # crea las tablas
npm run simulate                  # chatea con el bot en la terminal (no manda WhatsApp)
npm test                          # pruebas (usan una base aparte y un Claude falso: no gastan)
```

## Subirlo a Railway

1. Crea un proyecto nuevo con dos servicios: **PostgreSQL** y este repositorio. Pon **Root directory** en `chatbot-leslye` y **Start command** en `npm start`.
2. Llena las variables de `.env.example` en Railway. Los **datos bancarios van solo ahí**, nunca en el código.
3. En Zernio, apunta el webhook a `https://<tu-app>.up.railway.app/webhooks/zernio`.
4. Crea las 4 plantillas de la sección 6 de la especificación y espera a que salgan `APPROVED`.

## Pendiente antes de producción

- **Zernio:** no pude leer su documentación desde aquí. Hay que ajustar con sus docs las rutas de envío, el formato del webhook y la cabecera de firma en `src/messaging/messenger.ts`. Es lo único que depende de Zernio.
- **Datos que aún faltan de la clínica:** están en [`docs/respuestas_leslye.md`](docs/respuestas_leslye.md), sección "Aún pendiente". Mientras falten, el bot pasa esas preguntas a recepción.
- **Plantilla para apartar el horario después de 24 h:** hoy `approve-slot` devuelve un error y recepción le escribe a mano. Se puede crear con el texto 5.1 de la guía operativa.
- **Plantillas para Meta:** además de las 4 de la especificación, crear `recordatorio_siguiente_sesion` (UTILITY, es_MX):
  > ¡Hola, linda! Ya se acerca tu siguiente sesión de {{1}} en Clínica de Belleza By Leslye (las sesiones son cada 25 días). ¿Te gustaría que revisemos disponibilidad para agendarla?

  Ejemplo para Meta: `{{1}}` = `Depilación láser axila`.

## Fuentes

- [`docs/especificacion.md`](docs/especificacion.md): especificación técnica original.
- [`docs/guia_operativa.md`](docs/guia_operativa.md): guía de atención del equipo.
- [`docs/respuestas_leslye.md`](docs/respuestas_leslye.md): respuestas de la clínica del 5 dic 2026. Mandan sobre las otras dos (por ejemplo, el láser es Soprano Tridiodo Ice).
- Catálogo de Fresha: precios y duraciones del resto de servicios.

## Cambios respecto a la especificación

- **Sin `temperature`:** Claude Haiku 5.5 rechaza ese parámetro (error 400). En su lugar se usa `effort: "low"`.
- **`max_tokens` en 4000** en vez de 600, porque el razonamiento interno del modelo también cuenta ahí. La respuesta corta la controla el prompt.
- **El estado de la clienta** (fecha y hora, cita, queja abierta) va en un mensaje de sistema aparte, para no romper el caché del prompt principal.
- **Anticipo según el servicio:** $200 en servicios y $1,000 en cursos.
- **Siguiente sesión de láser:** al marcar un servicio de láser como realizado, se programa un recordatorio a los 22 días (las sesiones son cada 25).
