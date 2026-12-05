import express, { type Request, type Response, type NextFunction } from "express";
import crypto from "node:crypto";
import { DateTime } from "luxon";
import { config } from "./config.js";
import { pool } from "./db.js";
import type { Messenger } from "./messaging/messenger.js";
import { addTag, cancelJobs, getConversation, resumeBot, scheduleJob, windowOpen } from "./repo.js";
import { sendBotText } from "./brain.js";
import { isLaser } from "./tools/handlers.js";

function auth(req: Request, res: Response, next: NextFunction) {
  const given = (req.headers.authorization ?? "").replace(/^Bearer /, "");
  const ok = config.adminToken && given.length === config.adminToken.length &&
    crypto.timingSafeEqual(Buffer.from(given), Buffer.from(config.adminToken));
  if (!ok) return res.status(401).json({ error: "no autorizado" });
  next();
}

const fmt = (d: Date) => DateTime.fromJSDate(d).setZone(config.timezone).setLocale("es-MX");

async function loadAppt(id: string) {
  const r = await pool.query(`SELECT * FROM appointments WHERE id = $1`, [id]);
  return r.rows[0] ?? null;
}

export function adminRouter(messenger: Messenger) {
  const r = express.Router();
  r.use(express.json(), auth);

  r.get("/appointments", async (req, res) => {
    const status = req.query.status as string | undefined;
    const q = await pool.query(
      `SELECT a.*, c.phone, c.name FROM appointments a JOIN contacts c ON c.id = a.contact_id
        WHERE ($1::text IS NULL OR a.status = $1) ORDER BY a.created_at DESC LIMIT 100`,
      [status ?? null],
    );
    res.json(q.rows);
  });

  r.get("/conversations/paused", async (_req, res) => {
    const q = await pool.query(
      `SELECT cv.id, cv.paused_reason, cv.paused_at, ct.phone, ct.name FROM conversations cv
         JOIN contacts ct ON ct.id = cv.contact_id WHERE cv.bot_paused ORDER BY cv.paused_at DESC`,
    );
    res.json(q.rows);
  });

  /** Recepción vio hueco en Fresha. Body: { "scheduled_at": "2026-12-10T16:00:00-07:00" } */
  r.post("/appointments/:id/approve-slot", async (req, res) => {
    const appt = await loadAppt(req.params.id);
    if (!appt) return res.status(404).json({ error: "cita no encontrada" });
    const when = new Date(req.body?.scheduled_at);
    if (isNaN(when.getTime())) return res.status(400).json({ error: "scheduled_at inválido" });
    if (!config.bankDetails) return res.status(500).json({ error: "Falta BANK_DETAILS_RESTRICTED" });
    const conv = await getConversation(pool, appt.conversation_id);
    if (!conv) return res.status(404).json({ error: "conversación no encontrada" });
    if (!windowOpen(conv)) {
      // Fuera de la ventana de 24 h solo se permite plantilla, y los datos bancarios no van en plantillas.
      // Se ofrece el horario; cuando la clienta conteste, recepción vuelve a presionar approve-slot.
      const d = fmt(when);
      const params = [d.toFormat("cccc d 'de' LLLL"), d.toFormat("h:mm a"), appt.service_name];
      await pool.query(`UPDATE appointments SET scheduled_at = $2, updated_at = NOW() WHERE id = $1`, [appt.id, when]);
      await sendBotText(conv.id, conv.phone,
        `¡Hola, linda! Tenemos disponible el ${params[0]} a las ${params[1]} para ${params[2]} en Clínica de Belleza By Leslye ✨ ¿Te gustaría apartarlo? Respóndenos por aquí y te compartimos los datos para el anticipo.`,
        messenger, { name: "horario_disponible", params });
      return res.status(202).json({
        ok: true, template_sent: "horario_disponible",
        next: "Cuando la clienta conteste, vuelve a presionar approve-slot para mandarle los datos del anticipo.",
      });
    }
    const hold = new Date(Date.now() + config.depositHoldMinutes * 60_000);
    await pool.query(
      `UPDATE appointments SET status = 'hold_pending_deposit', scheduled_at = $2, hold_expires_at = $3, updated_at = NOW() WHERE id = $1`,
      [appt.id, when, hold],
    );
    await pool.query(`UPDATE conversations SET crm_stage = 'Pendiente de anticipo' WHERE id = $1`, [conv.id]);
    await addTag(pool, conv.contact_id, "Pendiente de anticipo");
    const d = fmt(when);
    await sendBotText(conv.id, conv.phone,
      `¡Perfecto, linda! Tenemos disponible el ${d.toFormat("cccc d 'de' LLLL")} a las ${d.toFormat("h:mm a")} para ${appt.service_name} ✨\n\n` +
      `Para apartar tu cita solicitamos un anticipo de $${Number(appt.deposit_amount).toFixed(0)} pesos, que se descuenta del total de tu servicio.\n\n` +
      `${config.bankDetails}\n\n📌 Concepto: tu nombre + servicio\n` +
      `📸 Una vez realizada la transferencia, envíanos el comprobante por este mismo WhatsApp.\n` +
      `⏳ Tienes una hora para realizar tu anticipo; si no lo recibimos, el horario volverá a estar disponible.`,
      messenger);
    for (const [type, min] of [["deposit_expiring_reminder", config.depositHoldMinutes - 15], ["deposit_expire_release", config.depositHoldMinutes]] as const) {
      await scheduleJob(pool, { contactId: conv.contact_id, conversationId: conv.id, appointmentId: appt.id, type, runAt: new Date(Date.now() + min * 60_000) });
    }
    await resumeBot(pool, conv.id);
    res.json({ ok: true, hold_expires_at: hold });
  });

  /** Recepción confirmó el depósito en el banco. Body: { "verified_by": "Leslye" } */
  r.post("/appointments/:id/verify-deposit", async (req, res) => {
    const appt = await loadAppt(req.params.id);
    if (!appt) return res.status(404).json({ error: "cita no encontrada" });
    if (!appt.scheduled_at) return res.status(400).json({ error: "la cita no tiene fecha (usa approve-slot primero)" });
    const conv = (await getConversation(pool, appt.conversation_id))!;
    await pool.query(
      `UPDATE appointments SET status = 'confirmed', deposit_verified_by = $2, deposit_verified_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [appt.id, req.body?.verified_by ?? "recepción"],
    );
    await cancelJobs(pool, conv.id, ["deposit_expiring_reminder", "deposit_expire_release"]);
    await addTag(pool, conv.contact_id, "Cita confirmada");
    const d = fmt(appt.scheduled_at);
    const params = [d.toFormat("cccc d 'de' LLLL"), d.toFormat("h:mm a"), appt.service_name];
    const text = `¡Muchas gracias, linda! Tu cita ha sido agendada para el ${params[0]} a las ${params[1]} para ${params[2]}. Te recordamos que contamos con 10 minutos de tolerancia y te pedimos asistir sin acompañantes. ¡Te esperamos en Clínica de Belleza By Leslye!`;
    await sendBotText(conv.id, conv.phone, text, messenger,
      windowOpen(conv) ? undefined : { name: "confirmacion_cita_agendada", params });
    const reminderAt = new Date(new Date(appt.scheduled_at).getTime() - 24 * 3600_000);
    if (reminderAt.getTime() > Date.now()) {
      await scheduleJob(pool, { contactId: conv.contact_id, conversationId: conv.id, appointmentId: appt.id, type: "appt_reminder_24h", runAt: reminderAt, template: "recordatorio_cita_24h" });
    }
    await resumeBot(pool, conv.id);
    res.json({ ok: true });
  });

  /** El servicio se realizó. Programa el seguimiento al día siguiente a las 11:00. */
  r.post("/appointments/:id/complete", async (req, res) => {
    const appt = await loadAppt(req.params.id);
    if (!appt) return res.status(404).json({ error: "cita no encontrada" });
    const conv = (await getConversation(pool, appt.conversation_id))!;
    await pool.query(`UPDATE appointments SET status = 'completed', updated_at = NOW() WHERE id = $1`, [appt.id]);
    await addTag(pool, conv.contact_id, "Servicio realizado");
    const runAt = DateTime.now().setZone(config.timezone).plus({ days: 1 }).set({ hour: 11, minute: 0, second: 0, millisecond: 0 });
    await scheduleJob(pool, { contactId: conv.contact_id, conversationId: conv.id, appointmentId: appt.id, type: "post_service_check", runAt: runAt.toJSDate(), template: "seguimiento_post_servicio" });
    let nextSessionAt: string | null = null;
    if (isLaser(appt.service_name)) {
      // Las sesiones de láser son cada 25 días: recordamos 3 días antes para que alcance a agendar.
      const at = DateTime.now().setZone(config.timezone).plus({ days: 22 }).set({ hour: 11, minute: 0, second: 0, millisecond: 0 });
      await scheduleJob(pool, { contactId: conv.contact_id, conversationId: conv.id, appointmentId: appt.id, type: "laser_next_session", runAt: at.toJSDate(), template: "recordatorio_siguiente_sesion", payload: { service: appt.service_name } });
      nextSessionAt = at.toISO();
    }
    res.json({ ok: true, post_service_check_at: runAt.toISO(), laser_next_session_at: nextSessionAt });
  });

  r.post("/conversations/:id/resume-bot", async (req, res) => {
    await resumeBot(pool, String(req.params.id));
    res.json({ ok: true });
  });

  return r;
}
