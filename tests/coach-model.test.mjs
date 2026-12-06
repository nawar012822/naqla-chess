import test from "node:test";
import assert from "node:assert/strict";
import { factsFromInput } from "../src/features/coach/model.ts";

/**
 * The facts handed to a model. They have to be exactly what the engine already decided: a model
 * given a wrong side, move number or loss writes a confident sentence about the wrong thing, and
 * the reader has no way to tell.
 */

const NF6 = {
  fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b kq - 3 3",
  played: { from: "g8", to: "f6", san: "Nf6" },
  bestUci: "g7g6",
  bestSan: "g6",
  lossCp: 1000,
  mateLoss: true,
  category: "blunder",
};

test("the facts carry the position, the move and the engine's verdict, nothing else", () => {
  const facts = factsFromInput(NF6, "ar-EG");
  assert.ok(facts);
  assert.equal(facts.fen, NF6.fenBefore);
  assert.equal(facts.side, "b", "black was to move in this position");
  assert.equal(facts.moveNumber, 3);
  assert.equal(facts.playedSan, "Nf6");
  assert.equal(facts.bestSan, "g6");
  assert.equal(facts.mateLoss, true);
  assert.equal(facts.lossCp, null, "a mate swing carries no centipawn number");
  assert.equal(facts.category, "blunder");
  assert.equal(facts.locale, "ar-EG");
});

test("a locale the endpoint does not speak is sent as English, and an equal best move is not repeated", () => {
  const facts = factsFromInput({ ...NF6, bestSan: "Nf6", mateLoss: false, lossCp: 42 }, "fr");
  assert.ok(facts);
  assert.equal(facts.locale, "en");
  assert.equal(facts.bestSan, undefined, "the engine's move and the played move are the same move");
  assert.equal(facts.lossCp, 42);
  assert.equal(facts.mateLoss, false);
});

test("an unreadable position produces no request at all", () => {
  assert.equal(factsFromInput({ ...NF6, fenBefore: "not a position" }, "ar-EG"), null);
});
