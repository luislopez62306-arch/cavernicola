import { config } from "./config.js";
import { tx } from "./db.js";
import type { IncomingEvent, Messenger } from "./messaging/messenger.js";
import { addTag, cancelJobs, pauseBot } from "./repo.js";
import { alertStaff } from "./alerts.js";
import { sendBotText } from "./brain.js";

export const RECEIPT_REPLY =
  "¡Gracias, linda! Recibimos tu comprobante. En un momento el equipo verifica el depósito para enviarte la confirmación oficial de tu cita.";

const RECEIPT_WORDS = /(comprobante|transferencia|anticipo|deposit[eé]|ya pagu[eé])/i;

/**
 * Procesa un evento del webhook. Devuelve rápido; la respuesta de la IA
 * la manda después el loop de debounce.
 */
export async function handleIncoming(ev: IncomingEvent, messenger: Messenger): Promise<"duplicate" | "ok"> {
  const action = await tx(async (c) => {
    const dup = await c.query(`SELECT 1 FROM messages WHERE zernio_message_id = $1`, [ev.messageId]);
    if (dup.rowCount) return { kind: "duplicate" as const };

    // ---- Mensaje saliente (eco) ----
    if (ev.direction === "out") {
      const known = await c.query(`SELECT id FROM conversations WHERE zernio_conversation_id = $1`, [ev.conversationId]);
      if (!known.rowCount) return { kind: "ok" as const }; // conversación que el bot nunca atendió
      const convId: string = known.rows[0].id;
      // ¿Es un mensaje que mandó el bot? (se guardó antes de enviarlo)
      const mine = await c.query(
        `SELECT id FROM messages WHERE conversation_id = $1 AND sender_type = 'bot'
           AND (zernio_message_id = $2 OR (COALESCE(content, '') = $3 AND created_at > NOW() - INTERVAL '5 minutes'))
         ORDER BY created_at DESC LIMIT 1`,
        [convId, ev.messageId, ev.text ?? ""],
      );
      if (mine.rowCount || ev.sentByApi) {
        if (mine.rowCount) {
          await c.query(`UPDATE messages SET zernio_message_id = $2 WHERE id = $1 AND zernio_message_id IS NULL`, [mine.rows[0].id, ev.messageId]);
        }
        return { kind: "ok" as const };
      }
      // Lo escribió una persona desde el WhatsApp de la clínica: el bot se calla.
      await c.query(
        `INSERT INTO messages (conversation_id, zernio_message_id, sender_type, content, media_url, media_type, processed_by_bot)
         VALUES ($1,$2,'human',$3,$4,$5,TRUE)`,
        [convId, ev.messageId, ev.text ?? null, ev.mediaUrl ?? null, ev.mediaType ?? null],
      );
      await pauseBot(c, convId, "human_reply");
      return { kind: "ok" as const };
    }

    if (!ev.phone) return { kind: "ok" as const };
    const contact = await c.query(
      `INSERT INTO contacts (phone, name) VALUES ($1,$2)
       ON CONFLICT (phone) DO UPDATE SET name = COALESCE(contacts.name, EXCLUDED.name), updated_at = NOW()
       RETURNING id`,
      [ev.phone, ev.name ?? null],
    );
    const contactId: string = contact.rows[0].id;
    const conv = await c.query(
      `INSERT INTO conversations (contact_id, zernio_conversation_id) VALUES ($1,$2)
       ON CONFLICT (zernio_conversation_id) DO UPDATE SET updated_at = NOW()
       RETURNING id, bot_paused`,
      [contactId, ev.conversationId],
    );
    const convId: string = conv.rows[0].id;

    // ---- Mensaje de la clienta ----
    await c.query(
      `INSERT INTO messages (conversation_id, zernio_message_id, sender_type, content, media_url, media_type)
       VALUES ($1,$2,'client',$3,$4,$5)`,
      [convId, ev.messageId, ev.text ?? null, ev.mediaUrl ?? null, ev.mediaType ?? null],
    );
    await c.query(`UPDATE conversations SET last_client_msg_at = NOW(), updated_at = NOW() WHERE id = $1`, [convId]);
    await cancelJobs(c, convId, ["followup_price_24h", "followup_price_4d"]);

    // Detección de comprobante de anticipo
    const hold = await c.query(
      `SELECT id, service_name FROM appointments WHERE conversation_id = $1 AND status = 'hold_pending_deposit'
        ORDER BY created_at DESC LIMIT 1`,
      [convId],
    );
    const isMedia = ev.mediaType === "image" || ev.mediaType === "document";
    if (hold.rowCount && (isMedia || RECEIPT_WORDS.test(ev.text ?? ""))) {
      const appt = hold.rows[0];
      await c.query(
        `UPDATE appointments SET status = 'receipt_sent', deposit_receipt_url = COALESCE($2, deposit_receipt_url), updated_at = NOW()
          WHERE id = $1`,
        [appt.id, ev.mediaUrl ?? null],
      );
      await c.query(`UPDATE messages SET processed_by_bot = TRUE WHERE zernio_message_id = $1`, [ev.messageId]);
      await cancelJobs(c, convId, ["deposit_expiring_reminder", "deposit_expire_release"]);
      await addTag(c, contactId, "Anticipo por verificar");
      await pauseBot(c, convId, "receipt_review");
      return { kind: "receipt" as const, convId, appt, contactId };
    }

    if (!conv.rows[0].bot_paused) {
      await c.query(
        `UPDATE conversations SET debounce_until = NOW() + make_interval(secs => $2) WHERE id = $1`,
        [convId, config.debounceSeconds],
      );
    }
    return { kind: "ok" as const };
  });

  if (action.kind === "duplicate") return "duplicate";
  if (action.kind === "receipt") {
    await alertStaff("Comprobante de anticipo recibido: verificar depósito", {
      telefono: ev.phone, servicio: action.appt.service_name, cita_id: action.appt.id, comprobante: ev.mediaUrl ?? "(texto)",
    });
    await sendBotText(action.convId, ev.phone!, RECEIPT_REPLY, messenger);
  }
  return "ok";
}
