function num(name: string, def: number): number {
  const v = process.env[name];
  return v ? Number(v) : def;
}

export const config = {
  databaseUrl: process.env.DATABASE_URL ?? "postgresql://bot:bot@localhost:5432/leslye",
  port: num("PORT", 3000),
  adminToken: process.env.ADMIN_API_TOKEN ?? "",
  llmModel: process.env.LLM_MODEL ?? "claude-haiku-5-5",
  timezone: process.env.CLINIC_TIMEZONE ?? "America/Mazatlan",
  debounceSeconds: num("DEBOUNCE_SECONDS", 5),
  depositHoldMinutes: num("DEPOSIT_HOLD_MINUTES", 60),
  bankDetails: process.env.BANK_DETAILS_RESTRICTED ?? "",
  staffAlertWebhookUrl: process.env.STAFF_ALERT_WEBHOOK_URL ?? "",
  reviewLink: process.env.GOOGLE_REVIEW_LINK ?? "https://maps.app.goo.gl/im9r2HZZTX5tq1ZP6?g_st=iwb",
  // "zernio" envía de verdad; "mock" solo escribe en consola (pruebas y simulador).
  messenger: process.env.MESSENGER ?? (process.env.ZERNIO_API_KEY ? "zernio" : "mock"),
  zernio: {
    apiKey: process.env.ZERNIO_API_KEY ?? "",
    accountId: process.env.ZERNIO_ACCOUNT_ID ?? "",
    webhookSecret: process.env.ZERNIO_WEBHOOK_SECRET ?? "",
    baseUrl: process.env.ZERNIO_BASE_URL ?? "https://api.zernio.com",
  },
  historyLimit: 12,
};
