import test from "node:test";
import assert from "node:assert/strict";
import { showsSinglePlayerNote } from "../src/features/social/api.ts";

// The one-player line belongs above the list only when the board really holds one player.
test("one player and nothing else shows the note", () => {
  assert.equal(showsSinglePlayerNote(1, 1), true);
});

test("an empty board keeps the empty state instead of the note", () => {
  assert.equal(showsSinglePlayerNote(0, 0), false);
});

test("two players on the board do not get the note", () => {
  assert.equal(showsSinglePlayerNote(2, 2), false);
});

test("a band filter that hides the only player does not claim there is one", () => {
  assert.equal(showsSinglePlayerNote(1, 0), false);
});

test("a band filter that leaves one of many visible does not claim there is one", () => {
  assert.equal(showsSinglePlayerNote(3, 1), false);
});
