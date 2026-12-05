import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://bot:bot@localhost:5432/leslye_test", ADMIN_API_TOKEN: "test-token", BANK_DETAILS_RESTRICTED: "Banco: PRUEBA | CLABE: 000", MESSENGER: "mock" },
    fileParallelism: false,
  },
});
