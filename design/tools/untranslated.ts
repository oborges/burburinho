// Finds interface text written directly in the code instead of in a dictionary: `node design/tools/untranslated.ts [file…]`.
// src/web/common/untranslated.test.ts runs it, with the few texts that are meant to be there.
import { parseSync } from "vite";
import { readFileSync, globSync } from "node:fs";

/** Attributes and properties a person reads or hears. */
const READ = /^(aria-label|aria-description|aria-roledescription|aria-valuetext|ariaLabel|title|placeholder|alt|label|text|body|caption|hint|message|heading|what|about|description|confirm|empty|sending|busy)$|Label$|Text$/;
const CALLS = /^(say|toast|announce|notify|alert|confirm|setError|setNote|setSay)$/;
export type Found = { file: string; line: number; kind: string; text: string };
type N = { type: string; start: number } & Record<string, any>;

export function scan(files: string[]): Found[] {
  const out: Found[] = [];
  for (const file of files) {
    const code = readFileSync(file, "utf8"), { program } = parseSync(file, code);
    const add = (n: N, kind: string, text: string) => { if (/\p{L}{2,}/u.test(text)) out.push({ file, line: code.slice(0, n.start).split("\n").length, kind, text: text.trim().replace(/\s+/g, " ") }); };
    /** The strings an expression can be, without looking inside calls. */
    const values = (n: N | null, kind: string): void => {
      if (!n) return;
      if (n.type === "Literal" && typeof n.value === "string") add(n, kind, n.value);
      else if (n.type === "TemplateLiteral") { add(n, kind, n.quasis.map((q: N) => q.value.cooked).join("…")); n.expressions.forEach((e: N) => values(e, kind)); }
      else if (n.type === "ConditionalExpression") { values(n.consequent, kind); values(n.alternate, kind); }
      else if (n.type === "LogicalExpression") { if (n.operator !== "&&") values(n.left, kind); values(n.right, kind); }
      else if (n.type === "BinaryExpression" && n.operator === "+") { values(n.left, kind); values(n.right, kind); }
      else if (["JSXExpressionContainer", "ParenthesizedExpression", "TSAsExpression"].includes(n.type)) values(n.expression, kind);
    };
    const name = (n: N): string => n.name?.name ?? n.name ?? n.value ?? "";
    const visit = (n: any, parent?: N): void => {
      if (Array.isArray(n)) return n.forEach((x) => visit(x, parent));
      if (!n || typeof n !== "object" || typeof n.type !== "string" || /^TS(Type|Interface)/.test(n.type)) return;
      if (n.type === "JSXText") add(n, "text", n.value);
      else if (n.type === "JSXExpressionContainer" && parent?.type !== "JSXAttribute") values(n, "text");
      else if (n.type === "JSXAttribute" && READ.test(name(n))) values(n.value, name(n));
      else if (n.type === "Property" && READ.test(name(n.key))) values(n.value.type === "AssignmentPattern" ? n.value.right : n.value, name(n.key));
      else if (n.type === "NewExpression" && /Error$/.test(name(n.callee))) n.arguments.forEach((a: N) => values(a, "error"));
      else if (n.type === "CallExpression" && CALLS.test(name(n.callee.property ?? n.callee))) n.arguments.forEach((a: N) => values(a, "said"));
      else if (n.type === "AssignmentExpression" && n.left.type === "MemberExpression" && /^(title|textContent|innerText)$/.test(name(n.left.property))) values(n.right, "title");
      for (const k of Object.keys(n)) if (k !== "type" && k !== "typeAnnotation") visit(n[k], n);
    };
    visit(program);
  }
  return out;
}
export const FILES = () => globSync(["src/web/**/*.{ts,tsx}", "design/system/components/**/*.{ts,tsx}", "src/shared/**/*.ts"]).filter((f) => !/\.test\.|i18n|strings\.ts|chart-text/.test(f)).sort();
if (import.meta.main) for (const f of scan(process.argv.length > 2 ? process.argv.slice(2) : FILES())) console.log(`${f.file}:${f.line}  ${f.kind}  ${f.text}`);
