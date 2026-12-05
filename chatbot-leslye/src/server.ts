import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";
import { migrate } from "./db.js";
import { adminRouter } from "./admin.js";
import { createMessenger, parseZernioWebhook, verifyZernioSignature } from "./messaging/messenger.js";
import { handleIncoming } from "./webhook.js";
import { startWorkers } from "./workers.js";

async function main() {
  await migrate();
  const messenger = createMessenger();
  const llm = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno
  const app = express();

  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.post("/webhooks/zernio", express.raw({ type: "*/*" }), async (req, res) => {
    const raw = req.body as Buffer;
    if (!verifyZernioSignature(raw, req.header("x-zernio-signature") ?? undefined)) {
      return res.status(401).send("firma inválida");
    }
    try {
      const ev = parseZernioWebhook(JSON.parse(raw.toString("utf8")));
      if (ev) await handleIncoming(ev, messenger);
      res.sendStatus(200);
    } catch (e) {
      console.error("[webhook]", e);
      res.sendStatus(500); // Zernio reintenta; la idempotencia evita duplicados
    }
  });

  app.use("/admin", adminRouter(messenger));
  startWorkers(llm, messenger);
  app.listen(config.port, () => console.log(`Bot de Clínica By Leslye escuchando en :${config.port} (envío: ${config.messenger})`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
