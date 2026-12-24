// Design-system showcase. Isolated from the app build.
// Run from the project root: npx vite --config design/system/vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const here = import.meta.dirname;
export default defineConfig({
  root: here,
  base: "./",
  plugins: [react()],
  server: { host: "127.0.0.1", port: 4341, strictPort: true },
  build: {
    outDir: resolve(here, "../../.design-env/system-dist"),
    emptyOutDir: true,
    rollupOptions: { input: { showcase: resolve(here, "showcase/index.html") } },
  },
});
