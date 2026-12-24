// Choosing a language, filling in a sentence and formatting numbers, without any words. The phone loads this and its own
// strings (src/web/audience/strings.ts); the presenter's screens load i18n.ts, which adds theirs.
//
// Locale: `?lang=pt` / `?lang=en` overrides; otherwise the first supported entry of navigator.languages; otherwise English.

export type Locale = "en" | "pt-BR";

/** Maps a BCP 47 tag or a `?lang=` value to a supported locale, or null. Any Portuguese becomes pt-BR. */
export function matchLocale(tag: string | null | undefined): Locale | null {
  const t = (tag ?? "").trim().toLowerCase();
  if (t === "pt" || t.startsWith("pt-")) return "pt-BR";
  if (t === "en" || t.startsWith("en-")) return "en";
  return null;
}

/** Pure locale resolution, so it can be tested without a browser. */
export function resolveLocale(search: string, languages: readonly string[]): Locale {
  const override = matchLocale(new URLSearchParams(search).get("lang"));
  if (override) return override;
  for (const l of languages) { const m = matchLocale(l); if (m) return m; }
  return "en";
}

let current: Locale | null = null;
export function locale(): Locale {
  if (current) return current;
  const search = typeof location === "undefined" ? "" : location.search;
  const langs = typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  return (current = resolveLocale(search, langs));
}
/** For tests and a future language switcher. */
export function setLocale(l: Locale) { current = l; }

export type Vars = Record<string, string | number>;
const numberFormats = new Map<Locale, Intl.NumberFormat>();
export function formatNumber(n: number, l: Locale = locale()) {
  let f = numberFormats.get(l);
  if (!f) numberFormats.set(l, (f = new Intl.NumberFormat(l)));
  return f.format(n);
}

function interpolate(s: string, vars: Vars | undefined, l: Locale) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? (typeof vars[k] === "number" ? formatNumber(vars[k] as number, l) : String(vars[k])) : m));
}

type PluralBase<K> = K extends `${infer B}.one` ? B : K extends `${infer B}.other` ? B : never;

/** `t` and `tn` for one set of dictionaries. A key missing from a language falls back to English. */
export function translator<K extends string>(words: Record<Locale, Record<K, string>>) {
  /** Translate a key. Numbers in `vars` are formatted for the locale (1.000 in Portuguese, 1,000 in English). */
  const t = (key: K, vars?: Vars, l: Locale = locale()): string => interpolate(words[l][key] ?? words.en[key], vars, l);
  /** Singular or plural, e.g. tn("people", 1) → "1 person". Zero is plural in both languages, as Brazilians write it on screens ("0 pontos"); Intl.PluralRules would say "0 ponto". */
  const tn = (base: PluralBase<K>, count: number, vars?: Vars, l: Locale = locale()): string =>
    t(`${base}.${count === 1 ? "one" : "other"}` as K, { count, ...vars }, l);
  return { t, tn };
}

/** Declares the page language, before the first screen is drawn (WCAG 3.1.1). */
export function declareLanguage() { document.documentElement.lang = locale(); }
