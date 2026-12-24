// The simulated audience speaks the protocol of the phones: its answers must be accepted, for every slide type that takes one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startServer } from "../src/server/testing/harness.ts";
import { newSlide } from "../src/shared/slides.ts";
import type { SlideType } from "../src/shared/types.ts";

test("simulated people answer, and none is refused", async (t) => {
  const s = await startServer(); t.after(() => s.stop());
  const types: SlideType[] = ["multiple_choice", "word_cloud", "scales", "ranking", "guess_number", "hundred_points", "quiz_choice", "quiz_text"];
  const p = await s.deck(types.map((k) => newSlide(k))), presenter = await s.presenter(p.id), people = 5; let refused = "";
  const bots = spawn(process.execPath, [fileURLToPath(new URL("./simulate.ts", import.meta.url)), p.slug, String(people), s.base], { stdio: ["ignore", "ignore", "pipe"] });
  bots.stderr.on("data", (d) => (refused += d)); t.after(() => bots.kill());
  await presenter.until((m) => m.counts.participants === people, "everybody in the room");
  for (const [i, k] of types.entries()) {
    presenter.send({ t: "goto", index: i }); if (k.startsWith("quiz")) presenter.send({ t: "quiz-start" });
    await presenter.until((m) => m.live.slideIndex === i && m.counts.responded === people, `answers to ${k}`, 12000);
  }
  assert.equal(refused, "");
});
