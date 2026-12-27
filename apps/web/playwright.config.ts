import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: [
    {
      command: "pnpm --filter @feature-flags/api start",
      url: "http://127.0.0.1:4000/health",
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
        PORT: "4000",
        DATABASE_PATH: "/tmp/feature-flags-e2e.db",
      },
    },
    {
      command: "pnpm --filter @feature-flags/web dev",
      url: "http://127.0.0.1:3000",
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_API_URL: "http://127.0.0.1:4000",
      },
    },
  ],
});
