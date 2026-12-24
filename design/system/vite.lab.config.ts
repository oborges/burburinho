// Builds the stage lab as one script and one stylesheet so the review page works from disk.
// Run from the project root: npx vite build --config design/system/vite.lab.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const here = import.meta.dirname, OUT = resolve(here, "../reviews/phase6/step-4-lab");
export default defineConfig({
  root: resolve(here, "lab"),
  // Library builds inline every font. The page links fonts.css instead, so they are taken out again.
  plugins: [react(), { name: "no-fonts", closeBundle() { const f = resolve(OUT, "lab.css"); writeFileSync(f, readFileSync(f, "utf8").replace(/@font-face\s*\{[^}]*\}/g, "")); } }],
  resolve: { alias: { "@bb": here } },
  define: { "process.env.NODE_ENV": '"production"' },
  build: {
    outDir: OUT, emptyOutDir: true, cssCodeSplit: false,
    lib: { entry: resolve(here, "lab/main.tsx"), formats: ["iife"], name: "BurburinhoLab", fileName: () => "lab.js", cssFileName: "lab" },
  },
});
