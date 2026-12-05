import test from "node:test";
import assert from "node:assert/strict";
import { drawOfferState, gameActions } from "../src/features/online/draw.ts";

const me = "me";
const them = "them";

test("a draw offer is read from the game row, not from local state", () => {
  assert.equal(drawOfferState(null, me, "active"), "none");
  assert.equal(drawOfferState(undefined, me, "active"), "none");
  assert.equal(drawOfferState(me, me, "active"), "sent");
  assert.equal(drawOfferState(them, me, "active"), "received");
});

test("an offer from the opponent is never shown as mine", () => {
  assert.equal(drawOfferState(them, me, "active"), "received");
  assert.equal(drawOfferState(them, them, "active"), "sent");
});

test("a finished game has no live offer whatever the row says", () => {
  assert.equal(drawOfferState(them, me, "finished"), "closed");
  assert.equal(drawOfferState(null, me, "aborted"), "closed");
});

test("a signed-out reader sees no offer and no actions", () => {
  assert.equal(drawOfferState(them, null, "active"), "none");
  const actions = gameActions("active", "none");
  assert.equal(actions.canOfferDraw, true);
});

test("actions follow the offer state", () => {
  assert.deepEqual(gameActions("active", "none"), { canResign: true, canOfferDraw: true, canAnswerDraw: false });
  assert.deepEqual(gameActions("active", "sent"), { canResign: true, canOfferDraw: false, canAnswerDraw: false });
  assert.deepEqual(gameActions("active", "received"), { canResign: true, canOfferDraw: false, canAnswerDraw: true });
  assert.deepEqual(gameActions("finished", "none"), { canResign: false, canOfferDraw: false, canAnswerDraw: false });
});
