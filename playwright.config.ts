import { defineConfig, devices } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import path from "node:path";

loadEnvConfig(process.cwd());
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
if (!testDatabaseUrl) throw new Error("Set TEST_DATABASE_URL to a separate local PostgreSQL database ending in _test.");
const testDatabase = new URL(testDatabaseUrl);
if (!/_test$/i.test(decodeURIComponent(testDatabase.pathname.slice(1)))
  || !["localhost", "127.0.0.1", "::1"].includes(testDatabase.hostname)) {
  throw new Error("Playwright requires a local test database whose name ends in _test.");
}
process.env.DATABASE_URL = testDatabaseUrl;

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: { baseURL: "http://localhost:3000", ...devices["Desktop Chrome"] },
  webServer: {
    command: "npm run dev -- --webpack",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      NEXT_TEST_WASM_DIR: process.env.NEXT_TEST_WASM_DIR ?? path.resolve("node_modules/@next/swc-wasm-nodejs"),
    },
  },
});
