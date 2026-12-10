import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5179",
    trace: "on-first-retry",
    headless: true,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 5179",
    env: { VITE_MICROSOFT_CLIENT_ID: "00000000-0000-4000-8000-000000000001" },
    url: "http://localhost:5179",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
