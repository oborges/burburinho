// .dockerignore and .ceignore must exclude the same things, must exclude secrets, and must never exclude what the build imports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const docker = read(".dockerignore"), ce = read(".ceignore");

test("both ignore files list the same patterns", () => assert.deepEqual(ce, docker));
test("secrets, local data and bulky design work stay out of the build context", () => {
  for (const p of [".git", ".deploy-secrets", ".env", "data", ".design-env", "design/screenshots", "design/prototypes", "design/references", "**/*.test.ts", "src/server/testing", "**/*.db", "**/*.tgz", "**/*.tar.gz", "**/burburinho-backup*"]) assert.ok(docker.includes(p), `${p} is not excluded`);
});
test("nothing the build needs is excluded", () => {
  for (const p of ["design", "design/system", "src", "public", "index.html", "app.html", "vite.config.ts"]) assert.ok(!docker.includes(p), `${p} must stay in the build context`);
});
test("Git ignores backups, databases and credentials, but not the example settings", (t) => {
  const root = fileURLToPath(new URL("../../", import.meta.url)), ignored = (f: string) => spawnSync("git", ["check-ignore", "-q", "--no-index", f], { cwd: root }).status;
  if (spawnSync("git", ["rev-parse"], { cwd: root }).status !== 0) return t.skip("not a Git checkout");
  for (const f of ["burburinho-backup.tgz", "burburinho-backup-2026-12-20.tar.gz", "old/copy.tgz", "x.tar.gz", "burburinho-backup/burburinho.db", "my.db-wal", "data/uploads/a.png", ".env", ".env.production", ".deploy-secrets"]) assert.equal(ignored(f), 0, `${f} could be committed`);
  for (const f of [".env.example", "compose.yaml", "src/server/db.ts", "INSTALL.md"]) assert.equal(ignored(f), 1, `${f} must be committed`);
});
test("the licence is the official text, and the notices name every package and font that ships", () => {
  const root = new URL("../../", import.meta.url), text = readFileSync(new URL("LICENSE", root));
  assert.equal(createHash("sha256").update(text).digest("hex"), "0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0");
  assert.equal(JSON.parse(readFileSync(new URL("package.json", root), "utf8")).license, "AGPL-3.0-or-later");
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("design/tools/third-party-notices.ts", root)), "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  for (const p of ["LICENSE", "THIRD-PARTY-NOTICES.md"]) assert.ok(!docker.includes(p));
});
