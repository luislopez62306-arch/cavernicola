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
   | Siguiente sesión de láser | 22 días después del servicio, 11:00 a. m. |

### Botones de recepción

Las rutas `/admin/*` requieren `Authorization: Bearer <ADMIN_API_TOKEN>`.

| Ruta | Qué hace |
|---|---|
| `GET /admin/appointments?status=pending_agenda_check` | Citas pendientes de revisar |
| `GET /admin/conversations/paused` | Conversaciones donde el bot está callado |
| `POST /admin/appointments/:id/approve-slot` con `{"scheduled_at": "2026-12-10T16:00:00-07:00"}` | Hay lugar en Fresha. Manda el horario y los datos bancarios, y aparta el horario 1 hora. Si la clienta lleva más de 24 h sin escribir, primero le ofrece el horario con plantilla. |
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

## Subirlo a Railway (cuando ya existan las cuentas)

> Hoy el bot **no está conectado a nada**. Sin `ZERNIO_API_KEY` no manda mensajes: solo los escribe en la consola.

1. Crea un proyecto nuevo con dos servicios: **PostgreSQL** y este repositorio. Pon **Root directory** en `chatbot-leslye` y **Start command** en `npm start`. Las tablas se crean solas al arrancar.
2. Llena las variables de `.env.example` en Railway. Los **datos bancarios van solo ahí**, nunca en el código.
3. En Zernio, conecta el número de WhatsApp de la clínica y crea un webhook:
   - **URL:** `https://<tu-app>.up.railway.app/webhooks/zernio`
   - **Eventos:** `message.received` y `message.sent`. El segundo hace falta para que el bot se calle cuando alguien de la clínica contesta desde el celular.
   - **Secret:** una clave larga. Ponla también en `ZERNIO_WEBHOOK_SECRET`. Con Zernio conectado, sin secreto el bot rechaza todo.
4. Crea en Meta (vía Zernio) las plantillas de abajo y espera a que salgan `APPROVED`.

### Plantillas de Meta (es_MX)

| Nombre | Tipo | Texto |
|---|---|---|
| `confirmacion_cita_agendada` | UTILITY | ¡Muchas gracias, linda! Tu cita ha sido agendada para el {{1}} a las {{2}} para {{3}}. Te recordamos que contamos con 10 minutos de tolerancia y te pedimos asistir sin acompañantes. ¡Te esperamos en Clínica de Belleza By Leslye! |
| `recordatorio_cita_24h` | UTILITY | ¡Hola, linda! Te recordamos tu cita de mañana {{1}} a las {{2}} para {{3}} en Clínica de Belleza By Leslye. ¿Nos confirmas tu asistencia, por favor? Si necesitas realizar algún cambio, avísanos con anticipación para revisar opciones. |
| `seguimiento_post_servicio` | UTILITY | ¡Hola, linda! Gracias por visitarnos en Clínica de Belleza By Leslye para tu servicio de {{1}}. Nos gustaría saber cómo te fue y si te sentiste cómoda durante tu visita. Tu opinión nos ayuda muchísimo a mejorar. |
| `recuperacion_interesada_4d` | MARKETING | ¡Hola, linda! Hace unos días nos pediste información sobre {{1}} en Clínica de Belleza By Leslye. Queríamos saber si todavía te interesa realizarlo o si te quedó alguna duda. Con gusto te ayudamos a revisar las opciones y disponibilidad. |
| `recordatorio_siguiente_sesion` | UTILITY | ¡Hola, linda! Ya se acerca tu siguiente sesión de {{1}} en Clínica de Belleza By Leslye (las sesiones son cada 25 días). ¿Te gustaría que revisemos disponibilidad para agendarla? |
| `horario_disponible` | UTILITY | ¡Hola, linda! Tenemos disponible el {{1}} a las {{2}} para {{3}} en Clínica de Belleza By Leslye ✨ ¿Te gustaría apartarlo? Respóndenos por aquí y te compartimos los datos para el anticipo. |

Ejemplos para Meta: `{{1}}` = `viernes 12 de diciembre`, `{{2}}` = `4:00 p. m.`, `{{3}}` = `Pedicure Spa`. En las de una sola variable, `{{1}}` = `Depilación láser axila`.

`horario_disponible` se usa cuando recepción presiona **approve-slot** y la clienta lleva más de 24 h sin escribir. Los datos bancarios no van en plantillas: cuando la clienta contesta, recepción vuelve a presionar approve-slot y ahí sí se mandan.

## Cómo se conecta con Zernio

Todo lo de Zernio está en `src/messaging/messenger.ts`, hecho con su documentación (docs.zernio.com):

- **Enviar:** `POST /v1/inbox/conversations/{conversationId}/messages` con `accountId` y `message`. Fuera de la ventana de 24 h usa `template.elements[0]` (nombre, `es_MX` y variables).
- **Recibir:** eventos `message.received` (clienta) y `message.sent` (salió del número). Si `sentVia` es `api`, lo mandó el bot. Si no, lo mandó una persona y el bot se pausa.
- **Firma:** `X-Zernio-Signature` = HMAC-SHA256 en hex del cuerpo crudo.
- Ignora mensajes de otras redes y los marcados `standby`.

## Lo que falta (no es código)

- **Cuentas:** Meta Business verificado con el número, Zernio, Anthropic y Railway.
- **Datos que confirmar con Leslye:** están en [`docs/respuestas_leslye.md`](docs/respuestas_leslye.md), sección "Aún pendiente". Mientras falten, el bot pasa esas preguntas a recepción.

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
