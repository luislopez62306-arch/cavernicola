import Anthropic from "@anthropic-ai/sdk";
import { DateTime } from "luxon";
import { config } from "./config.js";
import { pool, tx, type Db } from "./db.js";
import { SYSTEM_PROMPT_CLINICA_BY_LESLYE } from "./prompts/systemPrompt.js";
import { BOT_TOOLS } from "./tools/botTools.js";
import { runTool } from "./tools/handlers.js";
import { activeAppointment, getConversation, pauseBot, recordOutgoing, type Conversation } from "./repo.js";
import type { Messenger } from "./messaging/messenger.js";
import { alertStaff } from "./alerts.js";

export const TRANSFER_PHRASE =
  "Claro, linda. Para darte una respuesta correcta, permíteme compartir tu consulta directamente con Leslye o con el equipo. En cuanto tengamos respuesta, nos comunicamos contigo. 🤍";

/** Lo mínimo del cliente de Anthropic que usamos; así las pruebas pueden pasar uno falso. */
export interface LlmClient {
  messages: { create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> };
}

const MAX_TOOL_ROUNDS = 4;

async function buildHistory(db: Db, conversationId: string): Promise<Anthropic.MessageParam[]> {
  const r = await db.query(
    `SELECT sender_type, content, media_type FROM (
        SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT $2
      ) m ORDER BY created_at ASC`,
    [conversationId, config.historyLimit],
  );
  const out: Anthropic.MessageParam[] = [];
  for (const m of r.rows) {
    const role = m.sender_type === "client" ? "user" : "assistant";
    let text: string = m.content ?? "";
    if (m.media_type) text = `[La clienta envió un archivo: ${m.media_type}] ${text}`.trim();
    if (!text) continue;
    if (m.sender_type === "human") text = `[Respuesta de recepción] ${text}`;
    if (out.length === 0 && role === "assistant") continue; // el historial debe empezar con la clienta
    out.push({ role, content: text });
  }
  return out;
}

async function stateNote(db: Db, conv: Conversation): Promise<string> {
  const now = DateTime.now().setZone(config.timezone).setLocale("es-MX");
  const appt = await activeAppointment(db, conv.id);
  const lines = [
    `Fecha y hora actual en la clínica: ${now.toFormat("cccc d 'de' LLLL yyyy, h:mm a")}.`,
    `Nombre de la clienta (si lo sabemos): ${conv.name ?? "desconocido"}.`,
    `Etapa CRM: ${conv.crm_stage}. Servicio de interés: ${conv.interested_service ?? "sin definir"}.`,
  ];
  if (appt) {
    const when = appt.scheduled_at
      ? DateTime.fromJSDate(appt.scheduled_at).setZone(config.timezone).setLocale("es-MX").toFormat("cccc d 'de' LLLL, h:mm a")
      : appt.preferred_slot_text;
    lines.push(`Cita registrada: ${appt.service_name}, ${when}, estado "${appt.status}".`);
  }
  if (conv.has_open_complaint) lines.push("La clienta tiene una queja abierta: no envíes enlace de reseñas.");
  return "Estado actual (dato del sistema, no lo menciones tal cual):\n" + lines.join("\n");
}

/**
 * Guarda el mensaje ANTES de mandarlo, para que el eco que regresa por el webhook
 * se reconozca como del bot y no como de una persona (que pausaría el bot).
 */
export async function sendBotText(convId: string, phone: string, text: string, messenger: Messenger, template?: { name: string; params: string[] }) {
  const row = await pool.query(
    `INSERT INTO messages (conversation_id, sender_type, content, processed_by_bot) VALUES ($1,'bot',$2,TRUE) RETURNING id`,
    [convId, text],
  );
  const zc = await pool.query(`SELECT zernio_conversation_id FROM conversations WHERE id = $1`, [convId]);
  const to = { phone, conversationId: zc.rows[0]?.zernio_conversation_id ?? phone };
  const providerId = template
    ? await messenger.sendTemplate(to, template.name, template.params)
    : await messenger.sendText(to, text);
  if (providerId) {
    await pool.query(`UPDATE messages SET zernio_message_id = $2 WHERE id = $1`, [row.rows[0].id, providerId]);
  }
  await pool.query(`UPDATE conversations SET last_bot_msg_at = NOW() WHERE id = $1`, [convId]);
}

/**
 * Procesa los mensajes pendientes de una conversación y manda UNA sola respuesta.
 * Se llama desde el loop de debounce.
 */
export async function respond(convId: string, llm: LlmClient, messenger: Messenger): Promise<void> {
  const conv = await getConversation(pool, convId);
  if (!conv || conv.bot_paused) return;

  const pending = await pool.query(
    `SELECT id FROM messages WHERE conversation_id = $1 AND sender_type = 'client' AND processed_by_bot = FALSE`,
    [convId],
  );
  if (!pending.rowCount) return;
  const pendingIds = pending.rows.map((r) => r.id);

  const messages: Anthropic.MessageParam[] = await buildHistory(pool, convId);
  if (!messages.length) return;
  // Estado dinámico como mensaje de sistema al final: no rompe el caché del prompt fijo.
  messages.push({ role: "system", content: await stateNote(pool, conv) } as unknown as Anthropic.MessageParam);

  let pauseReason: string | undefined;
  let finalText = "";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await llm.messages.create({
      model: config.llmModel,
      max_tokens: 4000,
      output_config: { effort: "low" },
      system: [{ type: "text", text: SYSTEM_PROMPT_CLINICA_BY_LESLYE, cache_control: { type: "ephemeral" } }],
      tools: BOT_TOOLS,
      messages,
    } as Anthropic.MessageCreateParamsNonStreaming);

    if (res.stop_reason === "refusal") {
      pauseReason = "refusal";
      finalText = TRANSFER_PHRASE;
      await alertStaff("El modelo no respondió (rechazo); revisar conversación", { telefono: conv.phone });
      break;
    }

    const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    const toolUses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (text) finalText = text;
    if (res.stop_reason !== "tool_use" || toolUses.length === 0) break;

    messages.push({ role: "assistant", content: res.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      try {
        const out = await tx(async (c) => runTool(c, conv, tu.name, tu.input));
        if (out.pause) pauseReason = out.pause;
        results.push({ type: "tool_result", tool_use_id: tu.id, content: JSON.stringify(out.result) });
      } catch (e) {
        console.error(`[tool ${tu.name}]`, e);
        results.push({ type: "tool_result", tool_use_id: tu.id, content: "Error interno", is_error: true });
      }
    }
    messages.push({ role: "user", content: results });
  }

  if (!finalText) finalText = pauseReason ? TRANSFER_PHRASE : "";

  await tx(async (c) => {
    await c.query(`UPDATE messages SET processed_by_bot = TRUE WHERE id = ANY($1)`, [pendingIds]);
  });

  if (finalText) await sendBotText(convId, conv.phone, finalText, messenger);
  if (pauseReason) await pauseBot(pool, convId, pauseReason);
}
