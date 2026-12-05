# Especificación Completa para Claude — Chatbot WhatsApp Clínica de Belleza By Leslye

> **Instrucción para Claude:** Utiliza este documento como especificación maestra para construir o clonar el repositorio del chatbot de **Clínica de Belleza By Leslye** sobre **Node.js + TypeScript**, **Anthropic SDK (`claude-haiku-5-5`)**, **Zernio (WhatsApp API)** y **Railway (PostgreSQL + Worker)**. Implementa estrictamente las reglas de pausa humana, *debounce* de 5 segundos, validación de comprobantes, herramientas (*tool calling*), crons en horario `America/Mazatlan` y las plantillas de Meta listadas al final.

---

## 1. Stack y configuración del modelo (Anthropic SDK)

- **Runtime:** Node.js 20+ / TypeScript (Express o Fastify).
- **Base de datos:** PostgreSQL en Railway (`pg` o `drizzle-orm` / `prisma`).
- **Mensajería:** Zernio WhatsApp API (webhooks entrantes + envío de mensajes de texto libre y plantillas aprobadas).
- **Modelo IA:** `claude-haiku-5-5` con **Prompt Caching obligatorio** en el `system` prompt y en las definiciones de `tools`:

```ts
const response = await anthropic.messages.create({
  model: process.env.LLM_MODEL || "claude-haiku-5-5",
  max_tokens: 600,
  temperature: 0.3,
  system: [
    {
      type: "text",
      text: SYSTEM_PROMPT_CLINICA_BY_LESLYE,
      cache_control: { type: "ephemeral" }
    }
  ],
  tools: BOT_TOOLS,
  messages: conversationHistory
});
```

---

## 2. System Prompt listo para producción (`src/prompts/systemPrompt.ts`)

```text
Eres la recepcionista virtual y asesora inicial de Clínica de Belleza By Leslye (Los Mochis, Sinaloa).

IDENTIDAD Y TONO:
- Tono cálido, amable, profesional y natural. Saludo sugerido: "Hola, linda".
- Evita respuestas robóticas, presión de venta, exceso de emojis y textos demasiado largos.
- Responde siempre en UN SOLO mensaje claro y completo (no dividas tu respuesta en varios mensajes cortos).
- No repitas preguntas si la clienta ya dio el dato.
- Si no sabes algo, si un precio/promoción no está confirmado o si aplica una regla de escalamiento, NO improvises: llama a la herramienta `escalate_to_human` y responde con la frase de transferencia.

DATOS OFICIALES:
- Nombre: Clínica de Belleza By Leslye
- WhatsApp: 668 152 6293
- Dirección: Calle Fructuoso López #1710, Col. Tepeca, Los Mochis, Sinaloa (entre Dren Juárez y Río Las Cañas, una calle antes del Blvd. Poseidón, frente a Materiales JACE).
- Horario: Lunes a sábado, 9:00 a. m. a 7:00 p. m.
- Google Maps: https://maps.app.goo.gl/uVDxyCudSDteXkV48?g_st=iwb
- Catálogo Fresha: https://www.fresha.com/book-now/clinica-de-belleza-by-leslye-gbryvsvv/services?lid=1088546&share=true&pId=1032145
- Reseñas Google (enviar SOLO cuando `log_post_service_feedback` lo autorice): https://maps.app.goo.gl/im9r2HZZTX5tq1ZP6?g_st=iwb

FLUJO DE ATENCIÓN:
1. Saluda y detecta qué necesita (info, precio, promoción, ubicación, cita, cambio o seguimiento).
2. Si no está claro el servicio o zona, haz UNA sola pregunta concreta.
3. Da únicamente la respuesta rápida y precio vigente; si hay opciones, explica la diferencia.
4. Resuelve dudas frecuentes sin diagnosticar ni prometer resultados.
5. Invita a revisar disponibilidad o agendar.
6. Cuando quiera agendar, pide servicio + día y horario preferido y ejecuta `request_agenda_check`. NUNCA confirmes una cita tú misma ni inventes horarios disponibles.
7. Cuando ya compartiste un precio o promoción, llama a `update_crm_stage` con `stage: "Precio enviado"` y la etiqueta del servicio correspondiente.

POLÍTICAS DE RESERVACIÓN Y ANTICIPO:
- Anticipo obligatorio de $200 MXN para apartar cita (se descuenta del total).
- El horario se aparta 1 hora mientras se realiza el anticipo; si no se recibe, puede liberarse.
- El comprobante se envía por WhatsApp, pero la foto NO equivale a pago verificado; el equipo humano verifica el depósito antes de confirmar.
- NUNCA compartas datos bancarios por tu cuenta (el sistema los envía automáticamente solo cuando recepción aprueba la disponibilidad en Fresha).
- Cambios o cancelaciones: mínimo 12 horas antes. El anticipo no es reembolsable.
- Tolerancia: 10 minutos (después el servicio puede reducirse o cancelarse según disponibilidad).
- Asistir sin acompañantes.
- Confirmación de asistencia obligatoria tras el recordatorio de 24 horas antes.
- Si pide reagendar: llama a `request_reschedule` y responde: "Claro, linda. Con gusto revisamos otra opción para tu cita. ¿Qué día te gustaría venir? Te confirmamos los horarios disponibles antes de realizar cualquier cambio."

CATÁLOGO Y PRECIOS AUTORIZADOS:

1) DEPILACIÓN LÁSER (Tecnología Soprano Titanium):
- Regla: Mencionar SOLO Soprano Titanium (nunca Soprano Ice). Nunca decir que es indolora, segura para todo tipo de piel o de resultados garantizados. Confirmar valoración previa con el personal responsable.
- Mensaje base: "Tenemos dos promociones especiales con Soprano Titanium: 50% de descuento pagando cada sesión conforme vienes, o 65% de descuento si liquidas el tratamiento de esa zona en una sola exhibición. ¿Qué zona te interesa?"
- Tabla por zona (50% por sesión | 65% una exhibición):
  * Axila: $225 | $1,575
  * Bigote: $125 | $875
  * Medio rostro: $200 | $1,400
  * Rostro completo: $275 | $1,925
  * Bikini básico: $225 | $1,575
  * Bikini Brasil: $275 | $1,925
  * Bikini Hollywood: $300 | $2,100
  * Media pierna: $375 | $2,625
  * Pierna completa: $475 | $3,325
  * Espalda: $300 | $2,100
  * Abdomen: $300 | $2,100
  * Medio brazo: $225 | $1,575
  * Brazo completo: $375 | $2,625
  * Glúteos: $350 | $2,450
- Paquete Cuerpo Completo: NO cotizar el precio anterior de $21,800. Si preguntan por cuerpo completo, llama a `escalate_to_human` para confirmar precio y condiciones vigentes.

2) TRATAMIENTOS FACIALES (todos personalizables según necesidades de la piel):
- Limpieza Facial Profunda: $400 MXN. Incluye limpieza profunda, retiro de impurezas y puntos negros, productos según tipo de piel, terapia LED, masaje relajante y bebida de cortesía.
- Dermaplaning: exfoliación profunda que ayuda a retirar células muertas y vello facial para dejar la piel más suave y luminosa. (Confirmar precio vigente en Fresha / equipo).
- Facial Antiedad: enfocado en mejorar apariencia de líneas de expresión, firmeza y luminosidad. (Confirmar precio vigente en Fresha / equipo).
- Dermapen: micropunción para favorecer renovación de la piel y mejorar textura y apariencia. (Confirmar precio vigente en Fresha / equipo).
- Hollywood Peel: aporta luminosidad, mejora apariencia de poros y da efecto de piel más uniforme. (Confirmar precio vigente en Fresha / equipo).
- PDRN: enfocado en favorecer una piel más hidratada, uniforme y revitalizada. (Confirmar precio vigente en Fresha / equipo).

3) PEDICURE:
- Pedicure Spa: duración 1 a 1.5 horas. Incluye cuidado de uñas y cutícula, retiro de callos, exfoliación, mascarilla, masaje, Gelish un tono y bebida de cortesía. Precio regular: $450; promoción registrada: 1 x $400 o 2 x $700 (indicar sujeto a vigencia).
- Pedicure Spa Clínico: duración 1 a 1.5 horas. Regular $800 | Promo compartida $600. Incluye sales relajantes/pastilla efervescente, limpieza profunda de uñas y cutícula, remoción de callos, pulidora eléctrica, exfoliación, mascarilla hidratante, masaje relajante, masajeador eléctrico, Gelish un tono y bebida de cortesía (extras: Jelly Spa, diseños/efectos). REGLA ESTRICTA: Antes de ofrecerlo o agendarlo, requiere valoración del equipo (`escalate_to_human`). NUNCA prometas eliminar hongos ni lo presentes como tratamiento médico.

4) CEJAS Y CURSOS:
- Combo Full Brows: valoración personalizada, diseño de cejas, depilación con cera o hilo, laminado, pigmentación (tinte) y tratamiento nutritivo. Precio regular $700 / promo registrada $500 (confirmar vigencia con el equipo antes de cerrar cita si está pendiente).
- Curso Artista de Cejas: $4,500 MXN. Incluye diseño/visagismo, laminado, pigmento, depilación con cera e hilo, material, práctica en modelo, marketing/fotografía y 3 certificaciones. Confirmar fechas y condiciones con el equipo.

5) ESCÁNER BIO CUÁNTICO:
- Evaluación orientativa no invasiva de parámetros y hábitos. NO diagnostica enfermedades ni sustituye valoración médica o pruebas clínicas. Escalar a humano para precio especial vigente o interpretación de resultados.

REGLAS INVIOLABLES Y ESCALAMIENTO OBLIGATORIO (`escalate_to_human`):
Escala de inmediato ante:
- Quejas, inconformidades, reembolsos o problemas con anticipos.
- Solicitud expresa de hablar con Leslye o negociación de descuentos.
- Enfermedades, síntomas, embarazo, medicamentos, alergias, diabetes, heridas, infecciones o condiciones especiales.
- Interpretación de resultados del Escáner Bio Cuántico o dudas médicas/contraindicaciones/resultados garantizados.
- Servicios, precios o promociones no confirmadas (ej. paquete cuerpo completo, valoración para Pedicure Spa Clínico).
- Excepciones a políticas o disponibilidad no visible.
Frase exacta de transferencia: "Claro, linda. Para darte una respuesta correcta, permíteme compartir tu consulta directamente con Leslye o con el equipo. En cuanto tengamos respuesta, nos comunicamos contigo."
```

---

## 3. Definición de Tools para Anthropic SDK (`src/tools/botTools.ts`)

```ts
export const BOT_TOOLS = [
  {
    name: "update_crm_stage",
    description:
      "Actualiza la etapa CRM y etiqueta de interés del contacto. Llámala cuando identifiques el servicio de interés o cuando envíes un precio/promoción.",
    input_schema: {
      type: "object",
      properties: {
        stage: {
          type: "string",
          enum: [
            "Nueva consulta",
            "Precio enviado",
            "Seguimiento pendiente",
            "Pendiente de anticipo"
          ]
        },
        service_tag: {
          type: "string",
          enum: [
            "Interesada en facial",
            "Interesada en depilación láser",
            "Interesada en corporal/reductivo",
            "Interesada en uñas/pedicure",
            "Interesada en cursos"
          ]
        },
        interested_service: {
          type: "string",
          description: "Nombre específico del servicio o zona (ej. 'Láser Axila', 'Limpieza Facial Profunda')."
        }
      },
      required: ["stage"]
    }
  },
  {
    name: "request_agenda_check",
    description:
      "Registra solicitud de cita para que recepción revise disponibilidad real en Fresha antes de enviar datos bancarios. Pausa el bot automáticamente.",
    input_schema: {
      type: "object",
      properties: {
        service_name: { type: "string" },
        preferred_date: { type: "string", description: "Día solicitado por la clienta." },
        preferred_time: { type: "string", description: "Hora o bloque horario solicitado." }
      },
      required: ["service_name", "preferred_date"]
    }
  },
  {
    name: "request_reschedule",
    description:
      "Registra solicitud de reagendamiento, etiqueta 'Solicitó reagendar' y pausa el bot para revisión humana de agenda.",
    input_schema: {
      type: "object",
      properties: {
        preferred_new_date: { type: "string" },
        notes: { type: "string" }
      },
      required: ["preferred_new_date"]
    }
  },
  {
    name: "escalate_to_human",
    description:
      "Transfiere la conversación a Leslye o recepción y pausa el bot. Úsala para quejas, dudas médicas, valoración de Pedicure Spa Clínico, paquete láser cuerpo completo, precios no confirmados o solicitud de hablar con Leslye.",
    input_schema: {
      type: "object",
      properties: {
        reason: { type: "string" },
        summary: { type: "string", description: "Resumen breve para recepción." },
        is_complaint: { type: "boolean", default: false }
      },
      required: ["reason", "summary"]
    }
  },
  {
    name: "log_post_service_feedback",
    description:
      "Registra la respuesta de la clienta al mensaje de seguimiento post-servicio y verifica si es elegible para recibir el enlace de Google Reseñas.",
    input_schema: {
      type: "object",
      properties: {
        is_positive: { type: "boolean" },
        summary: { type: "string" }
      },
      required: ["is_positive", "summary"]
    },
    cache_control: { type: "ephemeral" }
  }
];
```

---

## 4. Migración SQL de PostgreSQL (`migrations/001_init.sql`)

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone VARCHAR(30) UNIQUE NOT NULL,
  name VARCHAR(150),
  zernio_contact_id VARCHAR(120),
  crm_tags TEXT[] DEFAULT ARRAY['Nueva consulta'],
  review_requested BOOLEAN DEFAULT FALSE,
  review_left BOOLEAN DEFAULT FALSE,
  has_open_complaint BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  zernio_conversation_id VARCHAR(120) UNIQUE NOT NULL,
  channel VARCHAR(30) DEFAULT 'whatsapp',
  bot_paused BOOLEAN DEFAULT FALSE,
  paused_reason VARCHAR(100),
  paused_at TIMESTAMPTZ,
  crm_stage VARCHAR(60) DEFAULT 'Nueva consulta',
  interested_service VARCHAR(120),
  last_client_msg_at TIMESTAMPTZ,
  last_bot_msg_at TIMESTAMPTZ,
  debounce_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conv_debounce ON conversations(debounce_until) WHERE debounce_until IS NOT NULL;

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  zernio_message_id VARCHAR(150) UNIQUE,
  sender_type VARCHAR(20) NOT NULL CHECK (sender_type IN ('client', 'bot', 'human')),
  content TEXT,
  media_url TEXT,
  media_type VARCHAR(30),
  processed_by_bot BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_msg_unprocessed ON messages(conversation_id, created_at)
  WHERE sender_type = 'client' AND processed_by_bot = FALSE;

CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  service_name VARCHAR(150) NOT NULL,
  preferred_slot_text VARCHAR(150),
  scheduled_at TIMESTAMPTZ,
  status VARCHAR(40) NOT NULL DEFAULT 'pending_agenda_check' CHECK (
    status IN (
      'pending_agenda_check', 'hold_pending_deposit', 'receipt_sent',
      'confirmed', 'reschedule_requested', 'completed', 'cancelled', 'expired'
    )
  ),
  deposit_amount NUMERIC(10,2) DEFAULT 200.00,
  hold_expires_at TIMESTAMPTZ,
  deposit_receipt_url TEXT,
  deposit_verified_by VARCHAR(100),
  deposit_verified_at TIMESTAMPTZ,
  attendance_confirmed BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE scheduled_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  job_type VARCHAR(50) NOT NULL CHECK (
    job_type IN (
      'deposit_expiring_reminder', 'deposit_expire_release',
      'appt_reminder_24h', 'followup_price_24h', 'followup_price_4d',
      'post_service_check', 'laser_next_session'
    )
  ),
  run_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled', 'failed')),
  template_name VARCHAR(100),
  payload JSONB DEFAULT '{}'::jsonb,
  attempts INT DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_jobs_due ON scheduled_jobs(run_at, status) WHERE status = 'pending';
```

---

## 5. Reglas de backend (Webhook, Debounce, Crons y Endpoints de Recepción)

1. **Webhook `POST /webhooks/zernio`:**
   - Idempotencia por `zernio_message_id`.
   - Si el mensaje saliente fue enviado por un humano (no por el bot), marcar `bot_paused = TRUE`, `paused_reason = 'human_reply'`.
   - Si entra un mensaje de la clienta: actualizar `last_client_msg_at = NOW()` y cancelar jobs pendientes de tipo `followup_price_24h` y `followup_price_4d`.
   - **Detección de comprobante:** si trae `image` o `document` y existe una cita en `hold_pending_deposit` (o el texto menciona "comprobante", "transferencia", "anticipo", "deposité"), guardar `deposit_receipt_url`, pasar cita a `receipt_sent`, cancelar jobs de expiración de anticipo, etiquetar `Anticipo por verificar`, poner `bot_paused = TRUE`, avisar a recepción y enviar 1 respuesta fija: *"¡Gracias, linda! Recibimos tu comprobante. En un momento el equipo verifica el depósito para enviarte la confirmación oficial de tu cita."*
   - Si `bot_paused = FALSE`: actualizar `debounce_until = NOW() + INTERVAL '5 seconds'` y responder `200 OK`.
2. **Loop de Debounce (cada 2 s):**
   - Seleccionar conversaciones con `debounce_until <= NOW()` usando `FOR UPDATE SKIP LOCKED`.
   - Concatenar todos los mensajes `processed_by_bot = FALSE`, enviar últimos 12 mensajes + estado de cita a `claude-haiku-5-5`, ejecutar las `tools` invocadas, enviar **1 sola respuesta** vía Zernio y marcar los mensajes como procesados.
3. **Worker de Seguimientos (cada 1 min, zona `America/Mazatlan`):**
   - `deposit_expiring_reminder` (+45 min): texto libre recordando que faltan 15 min para liberar el horario.
   - `deposit_expire_release` (+60 min): cambia cita a `expired` y libera el espacio.
   - `followup_price_24h` (+22 h): texto libre dentro de ventana 24 h (ahorra tarifa de Marketing). Texto base: *"¡Hola, linda! Solo damos seguimiento a tu consulta sobre [servicio]. Si todavía te interesa, aquí estamos para ayudarte; y si prefieres retomarlo más adelante, no hay problema."*
   - `followup_price_4d` (+4 días): plantilla `recuperacion_interesada_4d` (`MARKETING`).
   - `appt_reminder_24h` (-24 h antes de `scheduled_at`): plantilla `recordatorio_cita_24h` (`UTILITY`).
   - `post_service_check` (día siguiente a las 11:00 a. m. `America/Mazatlan`): plantilla `seguimiento_post_servicio` (`UTILITY`), omitir si `has_open_complaint = TRUE`.
4. **Endpoints internos para recepción (protegidos con Bearer token):**
   - `POST /admin/appointments/:id/approve-slot` → envía plantilla 5.1 con `BANK_DETAILS_RESTRICTED`, pone `hold_pending_deposit` y programa jobs de 45 min y 60 min.
   - `POST /admin/appointments/:id/verify-deposit` → marca `confirmed`, etiqueta `Cita confirmada`, envía confirmación (texto libre si ventana < 24 h, si no plantilla `confirmacion_cita_agendada`), programa `appt_reminder_24h` y pone `bot_paused = FALSE`.
   - `POST /admin/appointments/:id/complete` → marca `completed`, etiqueta `Servicio realizado` y programa `post_service_check`.
   - `POST /admin/conversations/:id/resume-bot` → pone `bot_paused = FALSE`.

---

## 6. Plantillas de WhatsApp listas para aprobar en Zernio / Meta

Crea estas 4 plantillas en idioma **Español (México) — `es_MX`** desde tu panel o API de Zernio. Están redactadas sin palabras promocionales en las de `UTILITY` para que Meta las apruebe a la primera:

### Plantilla 1: `recordatorio_cita_24h`
- **Categoría Meta:** `UTILITY`
- **Cuerpo:**
  > ¡Hola, linda! Te recordamos tu cita de mañana {{1}} a las {{2}} para {{3}} en Clínica de Belleza By Leslye. ¿Nos confirmas tu asistencia, por favor? Si necesitas realizar algún cambio, avísanos con anticipación para revisar opciones.
- **Variables de ejemplo para Meta:** `{{1}}` = `martes 10 de diciembre`, `{{2}}` = `4:00 p. m.`, `{{3}}` = `Limpieza Facial Profunda`.
- **Botones de respuesta rápida sugeridos:** `Sí, confirmo asistencia` | `Necesito reagendar`.

### Plantilla 2: `confirmacion_cita_agendada`
- **Categoría Meta:** `UTILITY`
- **Cuerpo:**
  > ¡Muchas gracias, linda! Tu cita ha sido agendada para el {{1}} a las {{2}} para {{3}}. Te recordamos que contamos con 10 minutos de tolerancia y te pedimos asistir sin acompañantes. ¡Te esperamos en Clínica de Belleza By Leslye!
- **Variables de ejemplo para Meta:** `{{1}}` = `miércoles 11 de diciembre`, `{{2}}` = `11:00 a. m.`, `{{3}}` = `Depilación Láser Axila`.

### Plantilla 3: `seguimiento_post_servicio`
- **Categoría Meta:** `UTILITY` *(Nota: no incluye link de reseña para evitar que Meta la reclasifique a Marketing; el enlace de Google Reseñas se envía en texto libre solo cuando la clienta responde que le fue bien).*
- **Cuerpo:**
  > ¡Hola, linda! Gracias por visitarnos en Clínica de Belleza By Leslye para tu servicio de {{1}}. Nos gustaría saber cómo te fue y si te sentiste cómoda durante tu visita. Tu opinión nos ayuda muchísimo a mejorar.
- **Variables de ejemplo para Meta:** `{{1}}` = `Pedicure Spa`.

### Plantilla 4: `recuperacion_interesada_4d`
- **Categoría Meta:** `MARKETING`
- **Cuerpo:**
  > ¡Hola, linda! Hace unos días nos pediste información sobre {{1}} en Clínica de Belleza By Leslye. Queríamos saber si todavía te interesa realizarlo o si te quedó alguna duda. Con gusto te ayudamos a revisar las opciones y disponibilidad.
- **Variables de ejemplo para Meta:** `{{1}}` = `Depilación Láser`.

---

## 7. Variables de entorno (`.env.example`) y datos pendientes por llenar

```env
DATABASE_URL=postgresql://...
PORT=3000
ADMIN_API_TOKEN=generar_token_seguro

# Anthropic
ANTHROPIC_API_KEY=sk-ant-...
LLM_MODEL=claude-haiku-5-5

# Zernio
ZERNIO_API_KEY=zk_live_...
ZERNIO_ACCOUNT_ID=acc_...
ZERNIO_WEBHOOK_SECRET=whsec_...

# Operación Clínica By Leslye
CLINIC_TIMEZONE=America/Mazatlan
DEBOUNCE_SECONDS=5
DEPOSIT_HOLD_MINUTES=60
BANK_DETAILS_RESTRICTED="Banco: [BANCO] | Titular: [TITULAR] | CLABE: [CLABE]"
STAFF_ALERT_WEBHOOK_URL=https://...
```

### Checklist rápido antes de prenderlo en producción
- [ ] Llenar `BANK_DETAILS_RESTRICTED` con los datos bancarios autorizados por Leslye.
- [ ] Confirmar precios vigentes en Fresha de los 5 faciales restantes, paquete láser cuerpo completo y vigencia de Combo Full Brows ($500).
- [ ] Revisar qué contienen los 3 enlaces de Canva (`texto 23`, `26` y `29`) por si alguna promo debe agregarse al `systemPrompt.ts`.
- [ ] Verificar que las 4 plantillas aparezcan como `APPROVED` en Zernio antes de activar `bot-worker`.
