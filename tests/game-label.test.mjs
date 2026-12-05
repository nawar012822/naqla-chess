import test from "node:test";
import assert from "node:assert/strict";
import { gameLabel, shortPlayerName } from "../src/features/community/game-label.ts";

test("a short name is left alone", () => {
  assert.equal(shortPlayerName("Hikaru"), "Hikaru");
  assert.equal(shortPlayerName("TrimitziosP7"), "TrimitziosP7");
});

test("a long name keeps its head and ends with an ellipsis", () => {
  assert.equal(shortPlayerName("mastheking1236463372727"), "mastheking12…");
  assert.equal(shortPlayerName("brantleykendalld"), "brantleykend…");
});

test("both names are cut at the same length and joined with an em dash", () => {
  assert.equal(gameLabel("mastheking1236463372727", "brantleykendalld"), "mastheking12… — brantleykend…");
  assert.equal(gameLabel("Hikaru", "Magnus"), "Hikaru — Magnus");
});

test("missing names become a placeholder instead of an empty label", () => {
  assert.equal(gameLabel(null, undefined), "? — ?");
  assert.equal(gameLabel("  ", "Magnus"), "? — Magnus");
});

test("a name at exactly the limit is not cut", () => {
  assert.equal(shortPlayerName("123456789012"), "123456789012");
  assert.equal(shortPlayerName("1234567890123"), "123456789012…");
});
