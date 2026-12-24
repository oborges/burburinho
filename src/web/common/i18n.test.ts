import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveLocale, matchLocale, t, tn, formatNumber } from "./i18n.ts";

test("?lang= overrides the browser languages", () => {
  assert.equal(resolveLocale("?lang=pt", ["en-US"]), "pt-BR");
  assert.equal(resolveLocale("?lang=en", ["pt-BR"]), "en");
  assert.equal(resolveLocale("?lang=pt-PT", []), "pt-BR");
});

test("the first supported browser language wins; unknown falls back to English", () => {
  assert.equal(resolveLocale("", ["fr-FR", "pt-BR", "en"]), "pt-BR");
  assert.equal(resolveLocale("", ["de", "fr"]), "en");
  assert.equal(resolveLocale("?lang=xx", ["pt"]), "pt-BR");
  assert.equal(resolveLocale("", []), "en");
  assert.equal(matchLocale("ptx"), null);
});

test("interpolation formats numbers for the locale", () => {
  assert.equal(t("res.answered", { n: 1260, of: 1480 }, "en"), "1,260 of 1,480 answered");
  assert.equal(t("res.answered", { n: 1260, of: 1480 }, "pt-BR"), "1.260 de 1.480 responderam");
  assert.equal(formatNumber(5000, "pt-BR"), "5.000");
});

test("one is singular, zero and the rest are plural", () => {
  assert.equal(tn("people", 1, undefined, "en"), "1 person");
  assert.equal(tn("people", 0, undefined, "en"), "0 people");
  assert.equal(tn("people", 1, undefined, "pt-BR"), "1 pessoa");
  assert.equal(tn("slides", 0, undefined, "pt-BR"), "0 slides");
  assert.equal(tn("people", 0, undefined, "pt-BR"), "0 pessoas");
  assert.equal(tn("people", 1480, undefined, "pt-BR"), "1.480 pessoas");
});
