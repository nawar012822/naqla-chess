import test from "node:test";
import assert from "node:assert/strict";
import { canOfferGameReview, reviewGameIdFor } from "../src/features/online/game-over-actions.ts";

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

test("the entry carries the saved game's own id, never the online game id", () => {
  assert.equal(reviewGameIdFor(true, "w", "games-row-1"), "games-row-1");
  assert.equal(reviewGameIdFor(true, null, "games-row-1"), null);
  assert.equal(reviewGameIdFor(false, "w", "games-row-1"), null);
  assert.equal(reviewGameIdFor(true, "b", null), null);
});
