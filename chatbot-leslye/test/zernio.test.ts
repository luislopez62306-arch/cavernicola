import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { parseZernioWebhook } from "../src/messaging/messenger.js";

// Formas tomadas de docs.zernio.com (webhooks message.received / message.sent)
const base = {
  id: "evt-1", timestamp: "2026-12-05T17:00:00Z",
  conversation: {}, account: {},
};

describe("adaptador de Zernio", () => {
  it("message.received con texto", () => {
    const ev = parseZernioWebhook({
      ...base, event: "message.received",
      message: {
        id: "m1", conversationId: "conv-9", platform: "whatsapp", platformMessageId: "wamid.A",
        direction: "incoming", text: "Hola, ¿precio del láser?", attachments: [],
        sender: { id: "5216680000000", name: "Ana", phoneNumber: "+5216680000000" },
        sentAt: "2026-12-05T17:00:00Z", isRead: false, sentVia: null,
      },
    });
    expect(ev).toEqual({
      messageId: "wamid.A", conversationId: "conv-9", phone: "5216680000000", name: "Ana",
      direction: "in", sentByApi: undefined, text: "Hola, ¿precio del láser?", mediaUrl: undefined, mediaType: undefined,
    });
  });

  it("message.received con foto (comprobante) y archivo", () => {
    const foto = parseZernioWebhook({
      ...base, event: "message.received",
      message: { id: "m2", conversationId: "c", platform: "whatsapp", platformMessageId: "w2", direction: "incoming",
        text: null, attachments: [{ type: "image", url: "https://api.zernio.com/v1/whatsapp/media/1" }], sender: { id: "521" } },
    });
    expect(foto?.mediaType).toBe("image");
    const pdf = parseZernioWebhook({
      ...base, event: "message.received",
      message: { id: "m3", conversationId: "c", platform: "whatsapp", platformMessageId: "w3", direction: "incoming",
        text: null, attachments: [{ type: "file", url: "u" }], sender: { id: "521" } },
    });
    expect(pdf?.mediaType).toBe("document");
  });

  it("message.sent: distingue al bot (api) de una persona (app del celular o panel)", () => {
    const sent = (sentVia: string | null) => parseZernioWebhook({
      ...base, event: "message.sent",
      message: { id: "m4", conversationId: "c", platform: "whatsapp", platformMessageId: "w4", direction: "outgoing",
        text: "hola", attachments: [], sender: { id: "clinica" }, sentVia },
    });
    expect(sent("api")?.sentByApi).toBe(true);
    expect(sent(null)?.sentByApi).toBe(false);
    expect(sent("human")?.sentByApi).toBe(false);
    expect(sent("api")?.direction).toBe("out");
    expect(sent("api")?.phone).toBeUndefined();
  });

  it("ignora otros eventos, otras redes y mensajes en standby", () => {
    expect(parseZernioWebhook({ ...base, event: "webhook.test" })).toBeNull();
    const msg = { id: "m", conversationId: "c", platformMessageId: "w", direction: "incoming", text: "x", attachments: [], sender: { id: "1" } };
    expect(parseZernioWebhook({ ...base, event: "message.received", message: { ...msg, platform: "instagram" } })).toBeNull();
    expect(parseZernioWebhook({ ...base, event: "message.received", message: { ...msg, platform: "whatsapp" }, metadata: { standby: true } })).toBeNull();
  });

  it("firma: HMAC-SHA256 hex del cuerpo crudo", async () => {
    process.env.ZERNIO_WEBHOOK_SECRET = "s3cr3t";
    const { config } = await import("../src/config.js");
    config.zernio.webhookSecret = "s3cr3t";
    const { verifyZernioSignature } = await import("../src/messaging/messenger.js");
    const raw = Buffer.from(JSON.stringify({ event: "webhook.test" }));
    const sig = crypto.createHmac("sha256", "s3cr3t").update(raw).digest("hex");
    expect(verifyZernioSignature(raw, sig)).toBe(true);
    expect(verifyZernioSignature(raw, "0".repeat(64))).toBe(false);
    expect(verifyZernioSignature(raw, undefined)).toBe(false);
    config.zernio.webhookSecret = "";
  });
});
