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
- **Precios que faltan:** dermaplaning, facial antiedad, dermapen, Hollywood Peel, PDRN, el paquete de cuerpo completo y la vigencia de Full Brows. Mientras falten, el bot pasa esas preguntas a recepción.
- **Soprano Titanium vs. Ice:** el prompt prohíbe decir "Ice", pero en Instagram aparece "Soprano Ice". Confirmarlo con Leslye.
- **Plantilla para apartar el horario:** si pasaron más de 24 h desde el último mensaje de la clienta, `approve-slot` devuelve un error y recepción le escribe a mano. La especificación menciona una "plantilla 5.1" que no está definida.
- **`laser_next_session`:** está en la base de datos, pero la especificación no dice cuándo se manda. Por ahora no se usa.

## Cambios respecto a la especificación

- **Sin `temperature`:** Claude Haiku 5.5 rechaza ese parámetro (error 400). En su lugar se usa `effort: "low"`.
- **`max_tokens` en 4000** en vez de 600, porque el razonamiento interno del modelo también cuenta ahí. La respuesta corta la controla el prompt.
- **El estado de la clienta** (fecha y hora, cita, queja abierta) va en un mensaje de sistema aparte, para no romper el caché del prompt principal.
