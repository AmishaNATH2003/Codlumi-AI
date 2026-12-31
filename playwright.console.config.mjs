import { defineConfig } from "@playwright/test";
import smoke from "./playwright.config.mjs";

// This separate, loopback-only server uses fake authentication and intercepted
// API responses. The runtime flags here are browser-test configuration only.
const baseURL = "http://127.0.0.1:4180";
export default defineConfig({
  ...smoke,
  testDir: "./tests/console-e2e",
  timeout: 90000,
  expect: { timeout: 25000 },
  use: {...smoke.use, baseURL},
  outputDir: "test-results/verified-console",
  reporter: [["list"], ["html", {open: "never", outputFolder: "playwright-report/verified-console"}]],
  webServer: {
    ...smoke.webServer,
    command: "npm run dev -- --force --host 127.0.0.1 --port 4180 --strictPort",
    url: baseURL,
    env: {
      ...smoke.webServer.env,
      VITE_VERIFIED_GENERATION_ENABLED: "true",
      VITE_GENERATED_EXECUTION_ENABLED: "true",
      VITE_CONSOLE_EXECUTION_ENABLED: "true",
    },
  },
});
