import type { Db } from "../db.js";
import { config } from "../config.js";
import { alertStaff } from "../alerts.js";
import { activeAppointment, addTag, cancelJobs, pauseBot, scheduleJob, type Conversation } from "../repo.js";

export interface ToolOutcome {
  result: Record<string, unknown>;
  /** Si es true, después de esta respuesta el bot queda en pausa. */
  pause?: string;
}

const HOUR = 3600_000;

/** Anticipo: $1,000 en cursos y $200 en servicios (respuesta de Leslye, 5 dic 2026). */
export function depositFor(serviceName: string): number {
  return /curso|capacitaci|asesor[ií]a|para cosmet/i.test(serviceName) ? 1000 : 200;
}

/** ¿Es depilación láser? (para el recordatorio de la siguiente sesión, cada 25 días). */
export function isLaser(serviceName: string): boolean {
  return /l[aá]ser|soprano/i.test(serviceName) && !/lipol[aá]ser/i.test(serviceName);
}

export async function runTool(db: Db, conv: Conversation, name: string, input: any): Promise<ToolOutcome> {
  switch (name) {
    case "update_crm_stage": {
      await db.query(
        `UPDATE conversations SET crm_stage = $2, interested_service = COALESCE($3, interested_service), updated_at = NOW()
          WHERE id = $1`,
        [conv.id, input.stage, input.interested_service ?? null],
      );
      await addTag(db, conv.contact_id, input.stage);
      if (input.service_tag) await addTag(db, conv.contact_id, input.service_tag);
      if (input.stage === "Precio enviado") {
        // Reinicia los seguimientos de precio: 22 h (texto libre) y 4 días (plantilla).
        await cancelJobs(db, conv.id, ["followup_price_24h", "followup_price_4d"]);
        const service = input.interested_service ?? conv.interested_service ?? "el servicio";
        const now = Date.now();
        await scheduleJob(db, {
          contactId: conv.contact_id, conversationId: conv.id, type: "followup_price_24h",
          runAt: new Date(now + 22 * HOUR), payload: { service },
        });
        await scheduleJob(db, {
          contactId: conv.contact_id, conversationId: conv.id, type: "followup_price_4d",
          runAt: new Date(now + 96 * HOUR), template: "recuperacion_interesada_4d", payload: { service },
        });
      }
      return { result: { ok: true } };
    }

    case "request_agenda_check": {
      const slot = [input.preferred_date, input.preferred_time].filter(Boolean).join(" ");
      const deposit = depositFor(input.service_name);
      const r = await db.query(
        `INSERT INTO appointments (contact_id, conversation_id, service_name, preferred_slot_text, deposit_amount)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [conv.contact_id, conv.id, input.service_name, slot, deposit],
      );
      await cancelJobs(db, conv.id, ["followup_price_24h", "followup_price_4d"]);
      await addTag(db, conv.contact_id, "Revisar agenda");
      await alertStaff("Solicitud de cita: revisar disponibilidad en Fresha", {
        clienta: conv.name ?? conv.phone, telefono: conv.phone, servicio: input.service_name,
        preferencia: slot, cita_id: r.rows[0].id,
      });
      return {
        result: { ok: true, note: "Recepción revisará la disponibilidad. Dile a la clienta que en breve le confirman horarios. No confirmes la cita ni des datos bancarios." },
        pause: "agenda_check",
      };
    }

    case "request_reschedule": {
      const appt = await activeAppointment(db, conv.id);
      if (appt) {
        await db.query(
          `UPDATE appointments SET status = 'reschedule_requested', notes = CONCAT_WS(' | ', notes, $2::text), updated_at = NOW()
            WHERE id = $1`,
          [appt.id, `Nueva fecha solicitada: ${input.preferred_new_date}${input.notes ? ` (${input.notes})` : ""}`],
        );
        await cancelJobs(db, conv.id, ["appt_reminder_24h"]);
      }
      await addTag(db, conv.contact_id, "Solicitó reagendar");
      await alertStaff("La clienta pide reagendar", {
        clienta: conv.name ?? conv.phone, telefono: conv.phone, nueva_fecha: input.preferred_new_date,
        notas: input.notes ?? "", cita_id: appt?.id ?? "sin cita registrada",
      });
      return { result: { ok: true }, pause: "reschedule" };
    }

    case "escalate_to_human": {
      await addTag(db, conv.contact_id, "Atención humana requerida");
      if (input.is_complaint) {
        await db.query(`UPDATE contacts SET has_open_complaint = TRUE, updated_at = NOW() WHERE id = $1`, [conv.contact_id]);
        await cancelJobs(db, conv.id, ["post_service_check", "followup_price_24h", "followup_price_4d"]);
        await addTag(db, conv.contact_id, "Queja abierta");
      }
      await alertStaff(input.is_complaint ? "⚠️ Queja de clienta" : "Conversación pasada a recepción", {
        clienta: conv.name ?? conv.phone, telefono: conv.phone, motivo: input.reason, resumen: input.summary,
      });
      return { result: { ok: true }, pause: input.is_complaint ? "complaint" : "escalated" };
    }

    case "log_post_service_feedback": {
      if (input.is_positive && !conv.review_requested && !conv.has_open_complaint) {
        await db.query(`UPDATE contacts SET review_requested = TRUE, updated_at = NOW() WHERE id = $1`, [conv.contact_id]);
        return {
          result: {
            send_review_link: true,
            review_link: config.reviewLink,
            note: "Agradece y comparte este enlace de reseñas de Google de forma amable, sin presionar.",
          },
        };
      }
      if (!input.is_positive) {
        await db.query(`UPDATE contacts SET has_open_complaint = TRUE, updated_at = NOW() WHERE id = $1`, [conv.contact_id]);
        await addTag(db, conv.contact_id, "Queja abierta");
        await alertStaff("Comentario negativo después del servicio", {
          clienta: conv.name ?? conv.phone, telefono: conv.phone, resumen: input.summary,
        });
        return {
          result: { send_review_link: false, note: "No envíes el enlace de reseñas. Usa la frase de transferencia." },
          pause: "negative_feedback",
        };
      }
      return { result: { send_review_link: false, note: "No envíes el enlace de reseñas; solo agradece." } };
    }

    default:
      return { result: { error: `Herramienta desconocida: ${name}` } };
  }
}
