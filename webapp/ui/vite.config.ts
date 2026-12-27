import type { ClientRequest } from "node:http";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// `make dev`: Vite has the pages, the Python server has the data.
const BACKEND = "http://localhost:8000";
const proxy = {
  target: BACKEND,
  changeOrigin: true,
  configure: (server: {
    on: (event: "proxyReq", callback: (request: ClientRequest) => void) => void;
  }) => {
    server.on("proxyReq", (request) => {
      if (request.getHeader("Origin")) request.setHeader("Origin", BACKEND);
    });
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": proxy, "/auth": proxy, "/media": proxy },
    // Not the whole repository: it can have webapp-data/ and app.env.
    fs: { allow: [".", "../../src/media"] },
  },
  build: { assetsInlineLimit: 0 },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
