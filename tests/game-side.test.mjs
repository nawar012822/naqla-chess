import test from "node:test";
import assert from "node:assert/strict";
import { resolveSide, otherSide, isColorChoice, COLOR_CHOICES } from "../src/features/game/side.ts";

test("a fixed choice is kept", () => {
  assert.equal(resolveSide("w"), "w");
  assert.equal(resolveSide("b"), "b");
});

test("random resolves to one side or the other and follows the draw", () => {
  assert.equal(resolveSide("random", () => 0.1), "w");
  assert.equal(resolveSide("random", () => 0.9), "b");
  const seen = new Set([0.1, 0.4, 0.6, 0.9].map((value) => resolveSide("random", () => value)));
  assert.deepEqual([...seen].sort(), ["b", "w"]);
});

test("the opposite side flips", () => {
  assert.equal(otherSide("w"), "b");
  assert.equal(otherSide("b"), "w");
});

test("only the three known choices are accepted from storage", () => {
  for (const value of COLOR_CHOICES) assert.equal(isColorChoice(value), true);
  assert.equal(isColorChoice("black"), false);
  assert.equal(isColorChoice(null), false);
});
