import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Other ports and a temporary folder, so a running copy of the app and its
// saved watchlist are not touched.
const WEB_PORT = "5183";
const API_PORT = "8010";
process.env.EQUITY_DESK_TEST_DATA ??= mkdtempSync(join(tmpdir(), "equity-desk-"));

export default defineConfig({
  testDir: "e2e",
  // The tests share one saved watchlist.
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `uv run uvicorn --factory equity_desk.main:create_app --host 127.0.0.1 --port ${API_PORT}`,
      cwd: "../backend",
      url: `http://127.0.0.1:${API_PORT}/api/v1/health`,
      env: {
        EQUITY_DESK_MODE: "demo",
        EQUITY_DESK_DATA_DIR: process.env.EQUITY_DESK_TEST_DATA,
      },
    },
    {
      command: "npm run dev",
      url: `http://127.0.0.1:${WEB_PORT}`,
      env: { WEB_PORT, API_PORT },
    },
  ],
});
