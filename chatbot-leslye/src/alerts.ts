import { config } from "./config.js";

/** Avisa a recepción. Usa STAFF_ALERT_WEBHOOK_URL (por ejemplo un webhook a Telegram o n8n). */
export async function alertStaff(title: string, details: Record<string, unknown>): Promise<void> {
  const text = `🔔 ${title}\n` + Object.entries(details).map(([k, v]) => `${k}: ${v}`).join("\n");
  console.log(`[alerta recepción] ${text}`);
  if (!config.staffAlertWebhookUrl) return;
  try {
    await fetch(config.staffAlertWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, title, ...details }),
    });
  } catch (e) {
    console.error("[alerta] no se pudo enviar:", e);
  }
}
