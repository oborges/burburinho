// Standalone Vite setup for the art-direction prototypes. Isolated from the app build.
// Run from the project root: npx vite --config design/prototypes/vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const here = import.meta.dirname;
export default defineConfig({
  root: here,
  plugins: [react()],
  server: { host: "127.0.0.1", port: 4340, strictPort: true },
  build: {
    outDir: resolve(here, "../../.design-env/prototypes-dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        compare: resolve(here, "index.html"),
        a: resolve(here, "concept-a/index.html"),
        b: resolve(here, "concept-b/index.html"),
        c: resolve(here, "concept-c/index.html"),
        d: resolve(here, "concept-d/index.html"),
      },
    },
  },
});
