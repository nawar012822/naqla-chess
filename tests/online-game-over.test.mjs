import test from "node:test";
import assert from "node:assert/strict";
import { canOfferGameReview } from "../src/features/online/game-over-actions.ts";

test("a spectator is offered nothing", () => {
  assert.equal(canOfferGameReview(true, null, true), false);
});

test("a running game is offered nothing", () => {
  assert.equal(canOfferGameReview(false, "w", true), false);
  assert.equal(canOfferGameReview(false, "b", true), false);
});

test("a finished game with no saved row is offered nothing", () => {
  assert.equal(canOfferGameReview(true, "w", false), false);
});

test("a participant of a finished, saved game is offered both entries", () => {
  assert.equal(canOfferGameReview(true, "w", true), true);
  assert.equal(canOfferGameReview(true, "b", true), true);
});
