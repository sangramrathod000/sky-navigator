import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  nitro: false,
  vite: {
    server: {
      host: "0.0.0.0",
      allowedHosts: true,
    },
    resolve: {
      alias: {
        "node:async_hooks": path.resolve(__dirname, "src/lib/async_hooks_stub.ts"),
        async_hooks: path.resolve(__dirname, "src/lib/async_hooks_stub.ts"),
      },
    },
  },
  tanstackStart: {
    // CLIENT-SIDE SPA (owner decision, CFG-02): build emits a static index.html shell so Capacitor can bundle it.
    // Server functions were replaced by src/lib/clientFn.ts, so no server is needed at runtime.
    spa: {
      enabled: true,
      prerender: { outputPath: "/index.html" },
    },
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
