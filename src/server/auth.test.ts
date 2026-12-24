import { test } from "node:test";
import assert from "node:assert/strict";
import { projectorToken, readProjectorToken } from "./auth.ts";

test("projector tokens name one presentation and expire", () => {
  const now = 1_800_000_000_000, { token, expiresAt } = projectorToken("deck-1", now);
  assert.equal(readProjectorToken(token, now), "deck-1");
  assert.equal(readProjectorToken(token, expiresAt - 1), "deck-1");
  assert.equal(readProjectorToken(token, expiresAt), null);
  assert.equal(readProjectorToken(token.replace("deck-1", "deck-2"), now), null);
  assert.equal(readProjectorToken(token.slice(0, -1) + (token.endsWith("0") ? "1" : "0"), now), null);
});
