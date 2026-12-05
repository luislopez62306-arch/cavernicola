import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { pool, migrate } from "../src/db.js";
import { MockMessenger } from "../src/messaging/messenger.js";
import { handleIncoming } from "../src/webhook.js";
import { runJobsOnce } from "../src/workers.js";
import { adminRouter } from "../src/admin.js";
import { depositFor, isLaser } from "../src/tools/handlers.js";
import { SYSTEM_PROMPT_CLINICA_BY_LESLYE as P } from "../src/prompts/systemPrompt.js";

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

describe("respuestas de Leslye (5 dic 2026)", () => {
  it("anticipo: $1,000 en cursos, $200 en servicios", () => {
    expect(depositFor("Curso Artista de Cejas")).toBe(1000);
    expect(depositFor("Lipoenzimas para cosmetólogas")).toBe(1000);
    expect(depositFor("Pedicure Spa")).toBe(200);
    expect(depositFor("Depilación láser axila")).toBe(200);
  });

  it("reconoce servicios de láser (pero no lipoláser)", () => {
    expect(isLaser("Depilación láser axila")).toBe(true);
    expect(isLaser("Laser Axila + bikini brasil")).toBe(true);
    expect(isLaser("Lipolaser")).toBe(false);
    expect(isLaser("Limpieza facial profunda")).toBe(false);
  });

  it("el prompt usa Soprano Tridiodo Ice y no menciona Titanium", () => {
    expect(P).toContain("Soprano Tridiodo Ice");
    expect(P).not.toMatch(/Titanium/);
    expect(P).toContain("cada 25 días");
    expect(P).toContain("$1,800"); // PDRN en promoción
  });

  it("al completar un servicio de láser programa la siguiente sesión, y el recordatorio se envía", async () => {
    await handleIncoming({ messageId: "a1", conversationId: "c-l", phone: "521668000", direction: "in", text: "hola" }, messenger);
    const conv = (await pool.query(`SELECT * FROM conversations`)).rows[0];
    const appt = (await pool.query(
      `INSERT INTO appointments (contact_id, conversation_id, service_name, scheduled_at, status)
       VALUES ($1,$2,'Depilación láser axila', NOW(), 'confirmed') RETURNING id`,
      [conv.contact_id, conv.id],
    )).rows[0];

    const app = express();
    app.use("/admin", adminRouter(messenger));
    const srv = app.listen(0);
    try {
      const port = (srv.address() as AddressInfo).port;
      const r = await fetch(`http://127.0.0.1:${port}/admin/appointments/${appt.id}/complete`, {
        method: "POST", headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" }, body: "{}",
      });
      const body = await r.json();
      expect(body.laser_next_session_at).toBeTruthy();
      const days = (new Date(body.laser_next_session_at).getTime() - Date.now()) / 86400_000;
      expect(days).toBeGreaterThan(21);
      expect(days).toBeLessThan(23.5);
    } finally {
      srv.close();
    }

    // Simula que ya llegó la fecha: la conversación lleva días sin mensajes, así que va con plantilla
    await pool.query(`UPDATE scheduled_jobs SET run_at = NOW() - INTERVAL '1 minute' WHERE job_type = 'laser_next_session'`);
    await pool.query(`UPDATE conversations SET last_client_msg_at = NOW() - INTERVAL '20 days'`);
    await runJobsOnce(messenger);
    const sent = messenger.sent.find((s) => s.template === "recordatorio_siguiente_sesion");
    expect(sent?.params).toEqual(["Depilación láser axila"]);
  });

  it("approve-slot fuera de 24 h manda la plantilla horario_disponible (sin datos bancarios)", async () => {
    await handleIncoming({ messageId: "b1", conversationId: "c-h", phone: "521668111", direction: "in", text: "hola" }, messenger);
    const conv = (await pool.query(`SELECT * FROM conversations`)).rows[0];
    await pool.query(`UPDATE conversations SET last_client_msg_at = NOW() - INTERVAL '30 hours'`);
    const appt = (await pool.query(
      `INSERT INTO appointments (contact_id, conversation_id, service_name) VALUES ($1,$2,'Pedicure Spa') RETURNING id`,
      [conv.contact_id, conv.id],
    )).rows[0];
    const app = express();
    app.use(express.json());
    app.use("/admin", adminRouter(messenger));
    const srv = app.listen(0);
    try {
      const port = (srv.address() as AddressInfo).port;
      const r = await fetch(`http://127.0.0.1:${port}/admin/appointments/${appt.id}/approve-slot`, {
        method: "POST", headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" },
        body: JSON.stringify({ scheduled_at: "2026-12-12T16:00:00-07:00" }),
      });
      expect(r.status).toBe(202);
    } finally {
      srv.close();
    }
    const sent = messenger.sent.find((x) => x.template === "horario_disponible");
    expect(sent?.params?.[2]).toBe("Pedicure Spa");
    const row = (await pool.query(`SELECT status FROM appointments WHERE id = $1`, [appt.id])).rows[0];
    expect(row.status).toBe("pending_agenda_check");
  });
});
