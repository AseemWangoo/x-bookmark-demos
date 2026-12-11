import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

const wasmPath = path.resolve(import.meta.dirname, "node_modules/sculta-3d/wasm/sculta.wasm");

function scultaWasm(): Plugin {
  const serve = (url: string | undefined): boolean =>
    url === "/sculta.wasm" || url?.startsWith("/sculta.wasm?") === true;

  return {
    name: "sculta-wasm",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!serve(req.url)) {
          next();
          return;
        }
        const bytes = readFileSync(wasmPath);
        res.setHeader("Content-Type", "application/wasm");
        res.setHeader("Content-Length", String(bytes.byteLength));
        res.end(bytes);
      });
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "sculta.wasm",
        source: readFileSync(wasmPath),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), scultaWasm()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
});
