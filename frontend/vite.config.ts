import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const { WEB_PORT = "5173", API_PORT = "8000" } = process.env;

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: Number(WEB_PORT),
    strictPort: true,
    // The browser only talks to Vite, which passes API requests to FastAPI.
    proxy: { "/api": `http://127.0.0.1:${API_PORT}` },
  },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"] },
});
