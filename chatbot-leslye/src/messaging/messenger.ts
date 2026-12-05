import crypto from "node:crypto";
import { config } from "../config.js";

/** Mensaje ya normalizado, venga de Zernio o del simulador. */
export interface IncomingEvent {
  messageId: string;
  conversationId: string;
  /** Teléfono de la clienta. En los mensajes salientes de Zernio no viene: se usa la conversación ya guardada. */
  phone?: string;
  name?: string;
  direction: "in" | "out";
  /** Saliente enviado por la API de Zernio (o sea, por este bot). Si es false/undefined, lo escribió una persona. */
  sentByApi?: boolean;
  text?: string;
  mediaUrl?: string;
  mediaType?: string; // image | document | audio | video | sticker
}

/** A quién se manda: Zernio responde por conversación; el teléfono es para registro y pruebas. */
export interface SendTarget {
  phone: string;
  conversationId: string;
}

export interface Messenger {
  /** Devuelve el id del mensaje en el proveedor (si lo da). */
  sendText(to: SendTarget, text: string): Promise<string | null>;
  sendTemplate(to: SendTarget, template: string, params: string[]): Promise<string | null>;
}

export class MockMessenger implements Messenger {
  sent: { to: string; text?: string; template?: string; params?: string[] }[] = [];
  async sendText(to: SendTarget, text: string) {
    this.sent.push({ to: to.phone, text });
    console.log(`\n[bot → ${to.phone}] ${text}\n`);
    return `mock-${crypto.randomUUID()}`;
  }
  async sendTemplate(to: SendTarget, template: string, params: string[]) {
    this.sent.push({ to: to.phone, template, params });
    console.log(`\n[plantilla ${template} → ${to.phone}] ${JSON.stringify(params)}\n`);
    return `mock-${crypto.randomUUID()}`;
  }
}

/**
 * Cliente de Zernio (docs.zernio.com, "Send message"):
 * POST /v1/inbox/conversations/{conversationId}/messages con { accountId, message }
 * o, fuera de la ventana de 24 h, con { accountId, template: { elements: [{ name, language, components }] } }.
 * Responde { success, data: { messageId, conversationId } }; messageId es el wamid de Meta.
 */
export class ZernioMessenger implements Messenger {
  private async post(conversationId: string, body: Record<string, unknown>): Promise<string | null> {
    const res = await fetch(
      `${config.zernio.baseUrl}/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.zernio.apiKey}`,
          "Content-Type": "application/json",
          // Si un reintento repite el mismo envío, Zernio no lo manda dos veces.
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ accountId: config.zernio.accountId, ...body }),
      },
    );
    if (!res.ok) throw new Error(`Zernio ${res.status}: ${await res.text()}`);
    const data = (await res.json().catch(() => ({}))) as { data?: { messageId?: string } };
    return data.data?.messageId ?? null;
  }
  sendText(to: SendTarget, text: string) {
    return this.post(to.conversationId, { message: text });
  }
  sendTemplate(to: SendTarget, template: string, params: string[]) {
    return this.post(to.conversationId, {
      template: {
        elements: [{
          name: template,
          language: "es_MX",
          components: params.length
            ? [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }]
            : [],
        }],
      },
    });
  }
}

/**
 * Firma de Zernio: X-Zernio-Signature es el HMAC-SHA256 (hex en minúsculas) del cuerpo crudo
 * con el `secret` que se puso al crear el webhook.
 */
export function verifyZernioSignature(rawBody: Buffer, signature: string | undefined): boolean {
  if (!config.zernio.webhookSecret) {
    // Sin secreto solo se acepta en desarrollo; con Zernio real el secreto es obligatorio.
    return config.messenger !== "zernio";
  }
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", config.zernio.webhookSecret).update(rawBody).digest("hex");
  const given = signature.trim().toLowerCase();
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

const MEDIA_TYPES: Record<string, string> = { file: "document" };

/**
 * Convierte un evento de Zernio al formato interno. Solo interesan:
 *  - message.received: la clienta escribió.
 *  - message.sent: salió un mensaje del número (de este bot por API, del panel de Zernio
 *    o de la app WhatsApp Business del celular de la clínica).
 * Devuelve null para todo lo demás (otros eventos, otras redes, mensajes en standby).
 */
export function parseZernioWebhook(body: any): IncomingEvent | null {
  const event = body?.event;
  if (event !== "message.received" && event !== "message.sent") return null;
  const m = body.message;
  if (!m?.conversationId || m.platform !== "whatsapp") return null;
  if (body.metadata?.standby) return null; // otra app atiende la conversación
  const att = Array.isArray(m.attachments) ? m.attachments[0] : undefined;
  const out = event === "message.sent" || m.direction === "outgoing";
  const phone = out ? undefined : String(m.sender?.phoneNumber ?? m.sender?.id ?? "").replace(/^\+/, "") || undefined;
  return {
    messageId: String(m.platformMessageId ?? m.id),
    conversationId: String(m.conversationId),
    phone,
    name: out ? undefined : m.sender?.name ?? m.sender?.whatsappUsername,
    direction: out ? "out" : "in",
    // sentVia "api" = lo mandó este bot. "human" (panel) o null (app del celular) = una persona.
    sentByApi: out ? m.sentVia === "api" : undefined,
    text: m.text ?? undefined,
    mediaUrl: att?.url,
    mediaType: att ? MEDIA_TYPES[att.type] ?? att.type : undefined,
  };
}

export function createMessenger(): Messenger {
  return config.messenger === "zernio" ? new ZernioMessenger() : new MockMessenger();
}
