import { defineConfig } from "@playwright/test";
import config from "../../playwright.config";

export default defineConfig({
  ...config,
  testDir: "../../tests/e2e",
  outputDir: "./test-results.local",
  workers: 2,
  projects: config.projects?.map(project => ({
    ...project,
    use: {
      ...project.use,
      launchOptions: { executablePath: process.env.CHROMIUM_EXECUTABLE },
    },
  })),
});
