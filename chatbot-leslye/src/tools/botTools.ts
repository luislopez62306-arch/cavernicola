import type Anthropic from "@anthropic-ai/sdk";

// Definiciones tal como vienen en docs/especificacion.md (sección 3).
// El orden no debe cambiar entre llamadas: forma parte del prefijo que se guarda en caché.
export const BOT_TOOLS: Anthropic.Tool[] = [
  {
    name: "update_crm_stage",
    description:
      "Actualiza la etapa CRM y etiqueta de interés del contacto. Llámala cuando identifiques el servicio de interés o cuando envíes un precio/promoción.",
    input_schema: {
      type: "object",
      properties: {
        stage: {
          type: "string",
          enum: ["Nueva consulta", "Precio enviado", "Seguimiento pendiente", "Pendiente de anticipo"],
        },
        service_tag: {
          type: "string",
          enum: [
            "Interesada en facial",
            "Interesada en depilación láser",
            "Interesada en corporal/reductivo",
            "Interesada en uñas/pedicure",
            "Interesada en cursos",
          ],
        },
        interested_service: {
          type: "string",
          description: "Nombre específico del servicio o zona (ej. 'Láser Axila', 'Limpieza Facial Profunda').",
        },
      },
      required: ["stage"],
    },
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
        preferred_time: { type: "string", description: "Hora o bloque horario solicitado." },
      },
      required: ["service_name", "preferred_date"],
    },
  },
  {
    name: "request_reschedule",
    description:
      "Registra solicitud de reagendamiento, etiqueta 'Solicitó reagendar' y pausa el bot para revisión humana de agenda.",
    input_schema: {
      type: "object",
      properties: {
        preferred_new_date: { type: "string" },
        notes: { type: "string" },
      },
      required: ["preferred_new_date"],
    },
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
        is_complaint: { type: "boolean" },
      },
      required: ["reason", "summary"],
    },
  },
  {
    name: "log_post_service_feedback",
    description:
      "Registra la respuesta de la clienta al mensaje de seguimiento post-servicio y verifica si es elegible para recibir el enlace de Google Reseñas.",
    input_schema: {
      type: "object",
      properties: {
        is_positive: { type: "boolean" },
        summary: { type: "string" },
      },
      required: ["is_positive", "summary"],
    },
    cache_control: { type: "ephemeral" },
  },
];
