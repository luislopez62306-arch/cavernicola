import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import express from "express";
import type { AddressInfo } from "node:net";
import { pool, migrate } from "../src/db.js";
import { MockMessenger, type IncomingEvent } from "../src/messaging/messenger.js";
import { handleIncoming, RECEIPT_REPLY } from "../src/webhook.js";
import { runDebounceOnce, runJobsOnce } from "../src/workers.js";
import { adminRouter } from "../src/admin.js";
import { TRANSFER_PHRASE, type LlmClient } from "../src/brain.js";

// ---- Claude falso: devuelve respuestas guionadas y guarda lo que recibió ----
type Step = { text?: string; tools?: { name: string; input: any }[]; refusal?: boolean };
class FakeLlm implements LlmClient {
  calls: Anthropic.MessageCreateParamsNonStreaming[] = [];
  constructor(public script: Step[]) {}
  messages = {
    create: async (p: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> => {
      this.calls.push(structuredClone(p));
      const s = this.script.shift() ?? { text: "ok" };
      const content: any[] = [];
      if (s.text) content.push({ type: "text", text: s.text });
      for (const [i, t] of (s.tools ?? []).entries()) content.push({ type: "tool_use", id: `tu_${this.calls.length}_${i}`, name: t.name, input: t.input });
      return {
        id: "msg", type: "message", role: "assistant", model: "fake", content,
        stop_reason: s.refusal ? "refusal" : s.tools?.length ? "tool_use" : "end_turn",
      } as unknown as Anthropic.Message;
    },
  };
}

let n = 0;
const PHONE = "5216681112233";
function msg(text: string, extra: Partial<IncomingEvent> = {}): IncomingEvent {
  return { messageId: `in-${++n}`, conversationId: "conv-1", phone: PHONE, name: "Ana", direction: "in", text, ...extra };
}
async function expireDebounce() {
  await pool.query(`UPDATE conversations SET debounce_until = NOW() - INTERVAL '1 second' WHERE debounce_until IS NOT NULL`);
}
async function conv() {
  return (await pool.query(`SELECT * FROM conversations WHERE zernio_conversation_id = 'conv-1'`)).rows[0];
}
async function jobs() {
  return (await pool.query(`SELECT job_type, status FROM scheduled_jobs ORDER BY created_at`)).rows;
}

let messenger: MockMessenger;
beforeAll(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
});
beforeEach(async () => {
  await pool.query("TRUNCATE contacts, conversations, messages, appointments, scheduled_jobs CASCADE");
  messenger = new MockMessenger();
});
afterAll(async () => { await pool.end(); });

describe("webhook y debounce", () => {
  it("junta varios mensajes seguidos en UNA sola respuesta", async () => {
    await handleIncoming(msg("hola"), messenger);
    await handleIncoming(msg("cuánto cuesta la limpieza facial?"), messenger);
    // Antes de los 5 s no responde
    const llm = new FakeLlm([{ text: "Hola, linda. La Limpieza Facial Profunda cuesta $400." }]);
    expect(await runDebounceOnce(llm, messenger)).toBe(0);
    await expireDebounce();
    expect(await runDebounceOnce(llm, messenger)).toBe(1);
    expect(llm.calls).toHaveLength(1);
    const userTexts = llm.calls[0].messages.filter((m) => m.role === "user").map((m) => m.content);
    expect(userTexts).toEqual(["hola", "cuánto cuesta la limpieza facial?"]);
    expect(messenger.sent).toHaveLength(1);
    // El prompt fijo va con caché; no lleva temperature (Haiku 5.5 lo rechaza)
    expect((llm.calls[0].system as any)[0].cache_control).toEqual({ type: "ephemeral" });
    expect((llm.calls[0] as any).temperature).toBeUndefined();
  });

  it("ignora un webhook repetido (mismo id)", async () => {
    const m = msg("hola");
    expect(await handleIncoming(m, messenger)).toBe("ok");
    expect(await handleIncoming(m, messenger)).toBe("duplicate");
    const c = await pool.query(`SELECT count(*)::int AS n FROM messages`);
    expect(c.rows[0].n).toBe(1);
  });

  it("si una persona contesta desde el WhatsApp de la clínica, el bot se pausa", async () => {
    await handleIncoming(msg("hola"), messenger);
    await handleIncoming({ ...msg("Hola Ana, soy Leslye"), direction: "out" }, messenger);
    const c = await conv();
    expect(c.bot_paused).toBe(true);
    expect(c.paused_reason).toBe("human_reply");
    await handleIncoming(msg("gracias"), messenger);
    await expireDebounce();
    expect(await runDebounceOnce(new FakeLlm([]), messenger)).toBe(0);
  });

  it("el eco de un mensaje del propio bot NO pausa", async () => {
    await handleIncoming(msg("hola"), messenger);
    await expireDebounce();
    await runDebounceOnce(new FakeLlm([{ text: "Hola, linda" }]), messenger);
    await handleIncoming({ ...msg("Hola, linda"), messageId: "echo-x", direction: "out" }, messenger);
    expect((await conv()).bot_paused).toBe(false);
  });
});

describe("herramientas", () => {
  it("al mandar precio programa seguimientos, y se cancelan si la clienta responde", async () => {
    await handleIncoming(msg("precio láser axila"), messenger);
    await expireDebounce();
    await runDebounceOnce(new FakeLlm([
      { tools: [{ name: "update_crm_stage", input: { stage: "Precio enviado", service_tag: "Interesada en depilación láser", interested_service: "Láser Axila" } }] },
      { text: "Axila: $225 por sesión." },
    ]), messenger);
    expect(await jobs()).toEqual([
      { job_type: "followup_price_24h", status: "pending" },
      { job_type: "followup_price_4d", status: "pending" },
    ]);
    const tags = (await pool.query(`SELECT crm_tags FROM contacts`)).rows[0].crm_tags;
    expect(tags).toContain("Interesada en depilación láser");
    await handleIncoming(msg("ok gracias"), messenger);
    expect((await jobs()).every((j) => j.status === "cancelled")).toBe(true);
  });

  it("escalar a humano pausa el bot y manda la frase de transferencia si el modelo no dio texto", async () => {
    await handleIncoming(msg("estoy embarazada, ¿me puedo hacer láser?"), messenger);
    await expireDebounce();
    await runDebounceOnce(new FakeLlm([
      { tools: [{ name: "escalate_to_human", input: { reason: "embarazo", summary: "Pregunta láser en embarazo" } }] },
      { text: "" },
    ]), messenger);
    expect((await conv()).bot_paused).toBe(true);
    expect(messenger.sent.at(-1)?.text).toBe(TRANSFER_PHRASE);
  });

  it("un rechazo del modelo pasa la conversación a recepción", async () => {
    await handleIncoming(msg("hola"), messenger);
    await expireDebounce();
    await runDebounceOnce(new FakeLlm([{ refusal: true }]), messenger);
    expect(messenger.sent.at(-1)?.text).toBe(TRANSFER_PHRASE);
    expect((await conv()).paused_reason).toBe("refusal");
  });
});

describe("flujo completo de cita con recepción", () => {
  async function startServer() {
    const app = express();
    app.use("/admin", adminRouter(messenger));
    const srv = app.listen(0);
    const port = (srv.address() as AddressInfo).port;
    const call = async (path: string, body: unknown = {}) => {
      const r = await fetch(`http://127.0.0.1:${port}/admin${path}`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer test-token" }, body: JSON.stringify(body),
      });
      return { status: r.status, body: await r.json() };
    };
    return { srv, call, port };
  }

  it("solicitud → apartar horario → comprobante → confirmar → completar", async () => {
    await handleIncoming(msg("quiero cita para limpieza facial el viernes en la tarde"), messenger);
    await expireDebounce();
    await runDebounceOnce(new FakeLlm([
      { tools: [{ name: "request_agenda_check", input: { service_name: "Limpieza Facial Profunda", preferred_date: "viernes", preferred_time: "tarde" } }] },
      { text: "Perfecto, linda. Revisamos disponibilidad y te confirmamos en breve." },
    ]), messenger);
    expect((await conv()).paused_reason).toBe("agenda_check");
    const appt = (await pool.query(`SELECT * FROM appointments`)).rows[0];
    expect(appt.status).toBe("pending_agenda_check");

    const { srv, call, port } = await startServer();
    try {
      // sin token → 401
      const unauth = await fetch(`http://127.0.0.1:${port}/admin/appointments/${appt.id}/approve-slot`, { method: "POST" });
      expect(unauth.status).toBe(401);

      const when = new Date(Date.now() + 3 * 24 * 3600_000).toISOString();
      expect((await call(`/appointments/${appt.id}/approve-slot`, { scheduled_at: when })).status).toBe(200);
      expect(messenger.sent.at(-1)?.text).toContain("CLABE: 000");
      expect((await conv()).bot_paused).toBe(false);

      // llega la foto del comprobante
      await handleIncoming(msg("", { mediaType: "image", mediaUrl: "https://x/comp.jpg" }), messenger);
      expect(messenger.sent.at(-1)?.text).toBe(RECEIPT_REPLY);
      const a2 = (await pool.query(`SELECT * FROM appointments`)).rows[0];
      expect(a2.status).toBe("receipt_sent");
      expect((await conv()).paused_reason).toBe("receipt_review");
      expect((await jobs()).filter((j) => j.job_type.startsWith("deposit")).every((j) => j.status === "cancelled")).toBe(true);

      expect((await call(`/appointments/${appt.id}/verify-deposit`, { verified_by: "Leslye" })).status).toBe(200);
      expect(messenger.sent.at(-1)?.text).toContain("Tu cita ha sido agendada");
      expect((await jobs()).some((j) => j.job_type === "appt_reminder_24h" && j.status === "pending")).toBe(true);
      expect((await conv()).bot_paused).toBe(false);

      expect((await call(`/appointments/${appt.id}/complete`)).status).toBe(200);
      expect((await jobs()).some((j) => j.job_type === "post_service_check")).toBe(true);
    } finally {
      srv.close();
    }
  });
});

describe("envíos programados", () => {
  it("manda el recordatorio con plantilla y libera el horario si no hay anticipo", async () => {
    await handleIncoming(msg("hola"), messenger);
    const c = await conv();
    const soon = new Date(Date.now() + 20 * 3600_000);
    const a = await pool.query(
      `INSERT INTO appointments (contact_id, conversation_id, service_name, scheduled_at, status) VALUES ($1,$2,'Pedicure Spa',$3,'confirmed') RETURNING id`,
      [c.contact_id, c.id, soon],
    );
    const b = await pool.query(
      `INSERT INTO appointments (contact_id, conversation_id, service_name, status) VALUES ($1,$2,'Cejas','hold_pending_deposit') RETURNING id`,
      [c.contact_id, c.id],
    );
    await pool.query(
      `INSERT INTO scheduled_jobs (contact_id, conversation_id, appointment_id, job_type, run_at) VALUES
        ($1,$2,$3,'appt_reminder_24h', NOW() - INTERVAL '1 minute'),
        ($1,$2,$4,'deposit_expire_release', NOW() - INTERVAL '1 minute')`,
      [c.contact_id, c.id, a.rows[0].id, b.rows[0].id],
    );
    expect(await runJobsOnce(messenger)).toBe(2);
    const tpl = messenger.sent.find((s) => s.template === "recordatorio_cita_24h");
    expect(tpl?.params?.[2]).toBe("Pedicure Spa");
    expect((await pool.query(`SELECT status FROM appointments WHERE id = $1`, [b.rows[0].id])).rows[0].status).toBe("expired");
    expect((await jobs()).every((j) => j.status === "sent")).toBe(true);
  });

  it("no manda el seguimiento de 22 h si ya pasaron 24 h sin mensajes de la clienta", async () => {
    await handleIncoming(msg("precio?"), messenger);
    const c = await conv();
    await pool.query(`UPDATE conversations SET last_client_msg_at = NOW() - INTERVAL '25 hours'`);
    await pool.query(
      `INSERT INTO scheduled_jobs (contact_id, conversation_id, job_type, run_at, payload) VALUES ($1,$2,'followup_price_24h', NOW(), '{"service":"Láser"}')`,
      [c.contact_id, c.id],
    );
    await runJobsOnce(messenger);
    expect(messenger.sent).toHaveLength(0);
    expect((await jobs())[0].status).toBe("cancelled");
  });
});
