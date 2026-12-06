import test from "node:test";
import assert from "node:assert/strict";
import { soundForMove } from "../src/lib/sound.ts";
import { defaultExperience, parseExperience } from "../src/lib/experience.ts";

test("an ordinary move is a move", () => {
  assert.equal(soundForMove({}), "move");
  assert.equal(soundForMove({ captured: false, check: false, over: false }), "move");
});

test("a capture is a capture", () => {
  assert.equal(soundForMove({ captured: true }), "capture");
});

test("a check outranks a capture, because it is the thing the player must notice", () => {
  assert.equal(soundForMove({ captured: true, check: true }), "check");
});

test("the end of the game outranks everything", () => {
  assert.equal(soundForMove({ captured: true, check: true, over: true }), "end");
});

test("sound is on for someone who never chose, including a stored setting from before it existed", () => {
  assert.equal(defaultExperience.sound, true);
  assert.equal(parseExperience(null).sound, true);
  assert.equal(parseExperience('{"textSize":"large","highContrast":true}').sound, true);
});

test("a muted setting survives a round trip", () => {
  const stored = JSON.stringify({ ...defaultExperience, sound: false });
  assert.equal(parseExperience(stored).sound, false);
});

test("a broken stored value does not silence the board", () => {
  assert.equal(parseExperience("not json").sound, true);
});
