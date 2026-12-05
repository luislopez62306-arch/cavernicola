import crypto from "node:crypto";
import { config } from "../config.js";

/** Mensaje entrante ya normalizado, venga de Zernio o del simulador. */
export interface IncomingEvent {
  messageId: string;
  conversationId: string;
  phone: string;
  name?: string;
  direction: "in" | "out";
  text?: string;
  mediaUrl?: string;
  mediaType?: string; // image | document | audio | ...
}

export interface Messenger {
  /** Devuelve el id del mensaje en el proveedor (si lo da). */
  sendText(to: string, text: string): Promise<string | null>;
  sendTemplate(to: string, template: string, params: string[]): Promise<string | null>;
}

export class MockMessenger implements Messenger {
  sent: { to: string; text?: string; template?: string; params?: string[] }[] = [];
  async sendText(to: string, text: string) {
    this.sent.push({ to, text });
    console.log(`\n[bot → ${to}] ${text}\n`);
    return `mock-${crypto.randomUUID()}`;
  }
  async sendTemplate(to: string, template: string, params: string[]) {
    this.sent.push({ to, template, params });
    console.log(`\n[plantilla ${template} → ${to}] ${JSON.stringify(params)}\n`);
    return `mock-${crypto.randomUUID()}`;
  }
}

/**
 * Cliente de Zernio.
 * PENDIENTE: no pude leer la documentación de Zernio desde aquí. Las rutas y los nombres
 * de campos de abajo son un supuesto y hay que ajustarlos con su documentación
 * antes de ponerlo en producción. Todo lo específico de Zernio está solo en este archivo.
 */
export class ZernioMessenger implements Messenger {
  private async post(pathname: string, body: unknown): Promise<string | null> {
    const res = await fetch(`${config.zernio.baseUrl}${pathname}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.zernio.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Zernio ${res.status}: ${await res.text()}`);
    const data = (await res.json().catch(() => ({}))) as { id?: string; message_id?: string };
    return data.message_id ?? data.id ?? null;
  }
  sendText(to: string, text: string) {
    return this.post("/v1/messages", { account_id: config.zernio.accountId, to, type: "text", text });
  }
  sendTemplate(to: string, template: string, params: string[]) {
    return this.post("/v1/messages", {
      account_id: config.zernio.accountId,
      to,
      type: "template",
      template: { name: template, language: "es_MX", parameters: params },
    });
  }
}

/** Verifica la firma HMAC-SHA256 del webhook (PENDIENTE: confirmar cabecera y formato en Zernio). */
export function verifyZernioSignature(rawBody: Buffer, signature: string | undefined): boolean {
  if (!config.zernio.webhookSecret) return true; // sin secreto configurado (desarrollo)
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", config.zernio.webhookSecret).update(rawBody).digest("hex");
  const given = signature.replace(/^sha256=/, "");
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Convierte el cuerpo del webhook de Zernio al formato interno (PENDIENTE: confirmar campos). */
export function parseZernioWebhook(body: any): IncomingEvent | null {
  const m = body?.message ?? body?.data ?? body;
  if (!m?.id) return null;
  return {
    messageId: String(m.id),
    conversationId: String(m.conversation_id ?? m.chat_id ?? m.from ?? m.to),
    phone: String(m.direction === "outbound" ? m.to : m.from),
    name: m.contact?.name ?? m.profile_name,
    direction: m.direction === "outbound" || m.from_me ? "out" : "in",
    text: m.text?.body ?? m.text ?? m.caption,
    mediaUrl: m.media?.url ?? m.image?.url ?? m.document?.url,
    mediaType: m.type && m.type !== "text" ? m.type : undefined,
  };
}

export function createMessenger(): Messenger {
  return config.messenger === "zernio" ? new ZernioMessenger() : new MockMessenger();
}
