// The site-root icons in public/ are copies of the brand masters in design/system/assets/brand/.
// This keeps them from drifting: regenerate the masters (brand README), then copy them to public/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
test("public/ icons match the brand masters byte for byte", () => {
  const files = readdirSync(new URL("public/", root));
  assert.ok(files.includes("favicon.svg") && files.includes("site.webmanifest"));
  for (const f of files) {
    const a = readFileSync(new URL(`public/${f}`, root));
    const b = readFileSync(new URL(`design/system/assets/brand/${f}`, root));
    assert.ok(a.equals(b), `public/${f} differs from design/system/assets/brand/${f}`);
  }
});

test("every icon the manifest names is in public/", () => {
  const m = JSON.parse(readFileSync(new URL("public/site.webmanifest", root), "utf8"));
  const files = readdirSync(new URL("public/", root));
  for (const i of m.icons) assert.ok(files.includes(i.src), `manifest icon ${i.src} missing from public/`);
});
