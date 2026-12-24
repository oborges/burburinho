// Writes THIRD-PARTY-NOTICES.md: the licence of everything that is in the container image or in the pages besides our own code.
// Usage: node design/tools/third-party-notices.ts [--check]     After adding or updating a dependency or a font.
// Not listed: build tools (they stay out of the image) and the base image, node:26-alpine, which brings its own licences.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../.."), at = (f: string) => resolve(root, f), read = (f: string) => readFileSync(at(f), "utf8").replace(/\r\n/g, "\n").trim();
const lock = JSON.parse(read("package-lock.json")).packages as Record<string, { version: string; dev?: boolean; license?: string }>;
const packages = Object.entries(lock).filter(([k, v]) => k && !v.dev).map(([k, v]) => {
  const name = k.replace(/.*node_modules\//, ""), file = readdirSync(at(k)).find((f) => /^(licen[cs]e|copying)/i.test(f)), p = JSON.parse(read(`${k}/package.json`));
  if (!v.license) throw new Error(`${name} names no licence`);
  const author = typeof p.author === "string" ? p.author : p.author?.name;
  return { name, version: v.version, license: v.license, text: file ? read(`${k}/${file}`) : `The package contains no licence file. Its package.json says: ${v.license}${author ? `, by ${author.replace(/\s*<.*?>/, "")}` : ""}.` };
});
// Vite is a build tool, but it writes a few lines of its own into the pages. Its file goes on with what Vite itself contains.
const vite = read("node_modules/vite/LICENSE.md").split(/\n#+ Licenses of bundled dependencies/i)[0].replace(/^#.*\n+/gm, "").trim();
packages.push({ name: "vite (its module loader)", version: lock["node_modules/vite"].version, license: lock["node_modules/vite"].license!, text: vite });
packages.sort((a, b) => a.name.localeCompare(b.name));
const FONTS = "design/system/assets/fonts", fonts = readdirSync(at(FONTS), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => ({ name: d.name, text: read(`${FONTS}/${d.name}/OFL.txt`) }));

const block = (t: string) => "```text\n" + t + "\n```";
const out = `# Third-party notices

Burburinho is licensed under the GNU Affero General Public License, version 3 or later ([LICENSE](LICENSE)). It contains the work of others, under the licences below. Made by \`design/tools/third-party-notices.ts\`: do not edit by hand.

## Fonts

The wordmark of Burburinho is drawn from Bricolage Grotesque.

${fonts.map((f) => `### ${f.name}\n\nSIL Open Font License 1.1. Files: \`${FONTS}/${f.name}/\`.\n\n${block(f.text)}`).join("\n\n")}

## Packages

| Package | Version | Licence |
|---|---|---|
${packages.map((p) => `| ${p.name} | ${p.version} | ${p.license} |`).join("\n")}

${packages.map((p) => `### ${p.name}\n\n${block(p.text)}`).join("\n\n")}
`;
const file = at("THIRD-PARTY-NOTICES.md");
if (!process.argv.includes("--check")) { writeFileSync(file, out); console.log(`${packages.length} packages, ${fonts.length} fonts`); }
else if (!existsSync(file) || readFileSync(file, "utf8") !== out) { console.error("THIRD-PARTY-NOTICES.md is out of date"); process.exit(1); }
else console.log(`notices complete: ${packages.length} packages, ${fonts.length} fonts`);
