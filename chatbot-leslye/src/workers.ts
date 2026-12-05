import { DateTime } from "luxon";
import { config } from "./config.js";
import { pool, tx } from "./db.js";
import { respond, sendBotText, type LlmClient } from "./brain.js";
import type { Messenger } from "./messaging/messenger.js";
import { getConversation, windowOpen } from "./repo.js";
import { alertStaff } from "./alerts.js";

/** Toma las conversaciones cuyo debounce venció y les responde. */
export async function runDebounceOnce(llm: LlmClient, messenger: Messenger): Promise<number> {
  const due = await tx(async (c) => {
    const r = await c.query(
      `SELECT id FROM conversations WHERE debounce_until IS NOT NULL AND debounce_until <= NOW() AND bot_paused = FALSE
        ORDER BY debounce_until LIMIT 10 FOR UPDATE SKIP LOCKED`,
    );
    const ids = r.rows.map((x) => x.id as string);
    if (ids.length) await c.query(`UPDATE conversations SET debounce_until = NULL WHERE id = ANY($1)`, [ids]);
    return ids;
  });
  for (const id of due) {
    try {
      await respond(id, llm, messenger);
    } catch (e) {
      console.error(`[debounce] error en conversación ${id}:`, e);
      // Reintenta en 30 s; los mensajes siguen sin procesar.
      await pool.query(`UPDATE conversations SET debounce_until = NOW() + INTERVAL '30 seconds' WHERE id = $1`, [id]);
    }
  }
  return due.length;
}

function fmtDate(d: Date) {
  return DateTime.fromJSDate(d).setZone(config.timezone).setLocale("es-MX");
}

type JobRow = {
  id: string; job_type: string; conversation_id: string; appointment_id: string | null;
  template_name: string | null; payload: any; attempts: number; created_at: Date;
};

/** Ejecuta un job. Devuelve 'sent' o 'cancelled' (si ya no aplica). */
async function executeJob(job: JobRow, messenger: Messenger): Promise<"sent" | "cancelled"> {
  const conv = await getConversation(pool, job.conversation_id);
  if (!conv) return "cancelled";
  const appt = job.appointment_id
    ? (await pool.query(`SELECT * FROM appointments WHERE id = $1`, [job.appointment_id])).rows[0]
    : null;

  switch (job.job_type) {
    case "deposit_expiring_reminder": {
      if (appt?.status !== "hold_pending_deposit" || !windowOpen(conv)) return "cancelled";
      await sendBotText(conv.id, conv.phone,
        "Hola, linda. Te recordamos que tu horario sigue apartado 15 minutos más. Si ya realizaste tu anticipo, envíanos tu comprobante por aquí para confirmar tu cita.",
        messenger);
      return "sent";
    }
    case "deposit_expire_release": {
      if (appt?.status !== "hold_pending_deposit") return "cancelled";
      await pool.query(`UPDATE appointments SET status = 'expired', updated_at = NOW() WHERE id = $1`, [appt.id]);
      await alertStaff("Horario liberado: no llegó el anticipo", { telefono: conv.phone, servicio: appt.service_name, cita_id: appt.id });
      return "sent";
    }
    case "followup_price_24h": {
      if (conv.bot_paused || conv.has_open_complaint || !windowOpen(conv)) return "cancelled";
      const service = job.payload?.service ?? "el servicio";
      await sendBotText(conv.id, conv.phone,
        `¡Hola, linda! Solo damos seguimiento a tu consulta sobre ${service}. Si todavía te interesa, aquí estamos para ayudarte; y si prefieres retomarlo más adelante, no hay problema.`,
        messenger);
      return "sent";
    }
    case "followup_price_4d": {
      if (conv.has_open_complaint) return "cancelled";
      const service = job.payload?.service ?? "nuestros servicios";
      const text = `¡Hola, linda! Hace unos días nos pediste información sobre ${service} en Clínica de Belleza By Leslye. Queríamos saber si todavía te interesa realizarlo o si te quedó alguna duda. Con gusto te ayudamos a revisar las opciones y disponibilidad.`;
      await sendBotText(conv.id, conv.phone, text, messenger, { name: "recuperacion_interesada_4d", params: [service] });
      return "sent";
    }
    case "appt_reminder_24h": {
      if (appt?.status !== "confirmed" || !appt.scheduled_at) return "cancelled";
      const d = fmtDate(appt.scheduled_at);
      const params = [d.toFormat("cccc d 'de' LLLL"), d.toFormat("h:mm a"), appt.service_name];
      const text = `¡Hola, linda! Te recordamos tu cita de mañana ${params[0]} a las ${params[1]} para ${params[2]} en Clínica de Belleza By Leslye. ¿Nos confirmas tu asistencia, por favor? Si necesitas realizar algún cambio, avísanos con anticipación para revisar opciones.`;
      await sendBotText(conv.id, conv.phone, text, messenger, { name: "recordatorio_cita_24h", params });
      return "sent";
    }
    case "post_service_check": {
      if (conv.has_open_complaint) return "cancelled";
      const service = appt?.service_name ?? job.payload?.service ?? "tu servicio";
      const text = `¡Hola, linda! Gracias por visitarnos en Clínica de Belleza By Leslye para tu servicio de ${service}. Nos gustaría saber cómo te fue y si te sentiste cómoda durante tu visita. Tu opinión nos ayuda muchísimo a mejorar.`;
      await sendBotText(conv.id, conv.phone, text, messenger, { name: "seguimiento_post_servicio", params: [service] });
      return "sent";
    }
    case "laser_next_session": {
      if (conv.has_open_complaint) return "cancelled";
      const service = job.payload?.service ?? appt?.service_name ?? "tu depilación láser";
      const text = `¡Hola, linda! ✨ Ya se acerca tu siguiente sesión de ${service} en Clínica de Belleza By Leslye (las sesiones son cada 25 días). ¿Te gustaría que revisemos disponibilidad para agendarla?`;
      await sendBotText(conv.id, conv.phone, text, messenger,
        windowOpen(conv) ? undefined : { name: "recordatorio_siguiente_sesion", params: [service] });
      return "sent";
    }
    default:
      return "cancelled";
  }
}

export async function runJobsOnce(messenger: Messenger): Promise<number> {
  const jobs: JobRow[] = await tx(async (c) => {
    const r = await c.query(
      `SELECT * FROM scheduled_jobs WHERE status = 'pending' AND run_at <= NOW()
        ORDER BY run_at LIMIT 20 FOR UPDATE SKIP LOCKED`,
    );
    if (r.rowCount) {
      await c.query(`UPDATE scheduled_jobs SET attempts = attempts + 1, updated_at = NOW() WHERE id = ANY($1)`, [r.rows.map((j) => j.id)]);
    }
    return r.rows;
  });
  for (const job of jobs) {
    try {
      const status = await executeJob(job, messenger);
      await pool.query(`UPDATE scheduled_jobs SET status = $2, updated_at = NOW() WHERE id = $1`, [job.id, status]);
    } catch (e) {
      const failed = job.attempts + 1 >= 3;
      await pool.query(
        `UPDATE scheduled_jobs SET status = $2, last_error = $3, run_at = NOW() + INTERVAL '5 minutes', updated_at = NOW() WHERE id = $1`,
        [job.id, failed ? "failed" : "pending", String(e)],
      );
      if (failed) await alertStaff("Falló un envío programado", { job: job.job_type, error: String(e) });
    }
  }
  return jobs.length;
}

export function startWorkers(llm: LlmClient, messenger: Messenger) {
  let busyD = false, busyJ = false;
  setInterval(async () => {
    if (busyD) return; busyD = true;
    try { await runDebounceOnce(llm, messenger); } finally { busyD = false; }
  }, 2000);
  setInterval(async () => {
    if (busyJ) return; busyJ = true;
    try { await runJobsOnce(messenger); } finally { busyJ = false; }
  }, 60_000);
}
