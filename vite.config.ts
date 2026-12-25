import type { Connect, Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import { openSync } from "./server/sync.mts";

/** The sync API in dev and preview, on its own database (.data/) so testing never touches real words. */
function devSync(): Plugin {
  const mount = ({ middlewares }: { middlewares: Connect.Server }) => {
    const api = openSync(process.env.DATA_DIR ?? path.resolve(import.meta.dirname, ".data"));
    middlewares.use((req, res, next) => {
      if (!req.url?.startsWith("/api/")) return next();
      void api.handle(req, res);
    });
  };
  return { name: "lexicon-sync", configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig({
  test: { environment: "jsdom", include: ["test/**/*.test.{ts,tsx}"], restoreMocks: true },
  plugins: [react(), devSync()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    open: true,
  },
});
