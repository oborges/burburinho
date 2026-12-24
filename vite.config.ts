import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  // The design system (design/DESIGN.md) is imported from source; nothing is copied into src/.
  resolve: { alias: { "@bb": resolve(import.meta.dirname, "design/system") } },
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        audience: resolve(import.meta.dirname, "index.html"),
        app: resolve(import.meta.dirname, "app.html"),
      },
    },
  },
});
