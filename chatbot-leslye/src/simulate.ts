// Chat de prueba en la terminal: escribes como clienta y ves lo que respondería el bot.
// No manda nada por WhatsApp. Necesita ANTHROPIC_API_KEY y una base de datos (DATABASE_URL).
// Uso: npm run simulate
import readline from "node:readline/promises";
import Anthropic from "@anthropic-ai/sdk";
import { migrate, pool } from "./db.js";
import { MockMessenger } from "./messaging/messenger.js";
import { handleIncoming } from "./webhook.js";
import { runDebounceOnce } from "./workers.js";

await migrate();
const messenger = new MockMessenger();
const llm = new Anthropic();
const phone = `sim-${Date.now()}`;
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log("Escribe como si fueras la clienta. 'salir' para terminar.\n");
let i = 0;
for (;;) {
  const text = (await rl.question("clienta> ")).trim();
  if (text === "salir") break;
  if (!text) continue;
  await handleIncoming({ messageId: `${phone}-${++i}`, conversationId: phone, phone, name: "Prueba", direction: "in", text }, messenger);
  await pool.query(`UPDATE conversations SET debounce_until = NOW() WHERE zernio_conversation_id = $1 AND debounce_until IS NOT NULL`, [phone]);
  await runDebounceOnce(llm, messenger);
  const c = await pool.query(`SELECT bot_paused, paused_reason FROM conversations WHERE zernio_conversation_id = $1`, [phone]);
  if (c.rows[0]?.bot_paused) console.log(`(bot en pausa: ${c.rows[0].paused_reason} — en producción aquí contesta recepción)\n`);
}
rl.close();
await pool.end();
