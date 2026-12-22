import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { openSync } from "./server/sync.mts";

/** The sync API in dev and preview, on its own database (.data/) so testing never touches real words. */
function devSync(): Plugin {
  const mount = ({ middlewares }: { middlewares: Connect.Server }) => {
    const api = openSync(process.env.DATA_DIR ?? path.resolve(__dirname, ".data"));
    middlewares.use(async (req, res, next) => {
      if (!(await api.handle(req, res))) next();
    });
  };
  return { name: "lexicon-sync", configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig({
  plugins: [react(), devSync()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    open: true,
  },
});
