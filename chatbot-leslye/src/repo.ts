import type { Db } from "./db.js";

export type JobType =
  | "deposit_expiring_reminder"
  | "deposit_expire_release"
  | "appt_reminder_24h"
  | "followup_price_24h"
  | "followup_price_4d"
  | "post_service_check"
  | "laser_next_session";

export interface Conversation {
  id: string;
  contact_id: string;
  zernio_conversation_id: string;
  bot_paused: boolean;
  crm_stage: string;
  interested_service: string | null;
  last_client_msg_at: Date | null;
  phone: string;
  name: string | null;
  has_open_complaint: boolean;
  review_requested: boolean;
}

export async function getConversation(db: Db, id: string): Promise<Conversation | null> {
  const r = await db.query(
    `SELECT cv.*, ct.phone, ct.name, ct.has_open_complaint, ct.review_requested
       FROM conversations cv JOIN contacts ct ON ct.id = cv.contact_id WHERE cv.id = $1`,
    [id],
  );
  return r.rows[0] ?? null;
}

/** La ventana de 24 h de WhatsApp: solo dentro de ella se puede mandar texto libre. */
export function windowOpen(conv: { last_client_msg_at: Date | null }, now = new Date()): boolean {
  return !!conv.last_client_msg_at && now.getTime() - new Date(conv.last_client_msg_at).getTime() < 24 * 3600_000;
}

export async function pauseBot(db: Db, conversationId: string, reason: string) {
  await db.query(
    `UPDATE conversations SET bot_paused = TRUE, paused_reason = $2, paused_at = NOW(),
       debounce_until = NULL, updated_at = NOW() WHERE id = $1`,
    [conversationId, reason],
  );
}

export async function resumeBot(db: Db, conversationId: string) {
  await db.query(
    `UPDATE conversations SET bot_paused = FALSE, paused_reason = NULL, paused_at = NULL, updated_at = NOW() WHERE id = $1`,
    [conversationId],
  );
}

export async function addTag(db: Db, contactId: string, tag: string) {
  await db.query(
    `UPDATE contacts SET crm_tags = CASE WHEN $2 = ANY(crm_tags) THEN crm_tags ELSE array_append(crm_tags, $2) END,
       updated_at = NOW() WHERE id = $1`,
    [contactId, tag],
  );
}

export async function scheduleJob(
  db: Db,
  j: {
    contactId: string;
    conversationId: string;
    appointmentId?: string | null;
    type: JobType;
    runAt: Date;
    template?: string;
    payload?: Record<string, unknown>;
  },
) {
  await db.query(
    `INSERT INTO scheduled_jobs (contact_id, conversation_id, appointment_id, job_type, run_at, template_name, payload)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [j.contactId, j.conversationId, j.appointmentId ?? null, j.type, j.runAt, j.template ?? null, j.payload ?? {}],
  );
}

export async function cancelJobs(db: Db, conversationId: string, types: JobType[]) {
  await db.query(
    `UPDATE scheduled_jobs SET status = 'cancelled', updated_at = NOW()
      WHERE conversation_id = $1 AND status = 'pending' AND job_type = ANY($2)`,
    [conversationId, types],
  );
}

export async function recordOutgoing(
  db: Db,
  conversationId: string,
  sender: "bot" | "human",
  content: string,
  providerId: string | null,
) {
  await db.query(
    `INSERT INTO messages (conversation_id, zernio_message_id, sender_type, content, processed_by_bot)
     VALUES ($1,$2,$3,$4,TRUE) ON CONFLICT (zernio_message_id) DO NOTHING`,
    [conversationId, providerId, sender, content],
  );
  if (sender === "bot") {
    await db.query(`UPDATE conversations SET last_bot_msg_at = NOW() WHERE id = $1`, [conversationId]);
  }
}

/** Cita activa más reciente de la conversación (no cerrada). */
export async function activeAppointment(db: Db, conversationId: string) {
  const r = await db.query(
    `SELECT * FROM appointments WHERE conversation_id = $1
       AND status NOT IN ('completed','cancelled','expired') ORDER BY created_at DESC LIMIT 1`,
    [conversationId],
  );
  return r.rows[0] ?? null;
}
