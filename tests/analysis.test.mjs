import test from "node:test";
import assert from "node:assert/strict";
import {
  EQUIVALENT_MOVE_CP,
  LOSS_THRESHOLDS,
  MIN_ACCURACY_MOVES,
  storableDepth,
  accuracyFor,
  classify,
  evaluationLoss,
  formatUciMove,
  isEquivalentMove,
  scoreAsWhite,
  scoreForMover,
} from "../src/lib/analysis.ts";

const WHITE_TO_MOVE = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const BLACK_TO_MOVE = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1";

test("engine scores are normalized to White's perspective", () => {
  assert.equal(scoreAsWhite({ scoreCp: 120, mate: null }, WHITE_TO_MOVE), 120);
  assert.equal(scoreAsWhite({ scoreCp: 120, mate: null }, BLACK_TO_MOVE), -120);
});

test("mate scores keep their sign after normalization and shrink with distance", () => {
  const nearMate = scoreAsWhite({ scoreCp: null, mate: 2 }, WHITE_TO_MOVE);
  const farMate = scoreAsWhite({ scoreCp: null, mate: 8 }, WHITE_TO_MOVE);
  assert.ok(nearMate > farMate);
  assert.ok(scoreAsWhite({ scoreCp: null, mate: -3 }, WHITE_TO_MOVE) < 0);
  // Black delivering mate must read as negative for White.
  assert.ok(scoreAsWhite({ scoreCp: null, mate: 3 }, BLACK_TO_MOVE) < 0);
});

test("a delivered checkmate is not scored as a loss for the mating side", () => {
  const beforeMate = scoreAsWhite({ scoreCp: null, mate: 1 }, WHITE_TO_MOVE);
  const mated = scoreAsWhite({ scoreCp: null, mate: 0 }, BLACK_TO_MOVE);
  assert.ok(beforeMate !== null && mated !== null);
  // Mate in 1 and the delivered mate differ by the mate distance, never by a full swing.
  assert.equal(classify(evaluationLoss(beforeMate, mated, "w")), "good");
  // The side that is already mated reads as losing, in either colour.
  assert.ok(scoreAsWhite({ scoreCp: null, mate: 0 }, WHITE_TO_MOVE) < 0);
  assert.ok(scoreAsWhite({ scoreCp: null, mate: 0 }, BLACK_TO_MOVE) > 0);
});

test("missing evaluations never invent a score", () => {
  assert.equal(scoreAsWhite({ scoreCp: null, mate: null }, WHITE_TO_MOVE), null);
  assert.equal(scoreForMover(null, "w"), null);
});

test("score for mover flips for the black player", () => {
  assert.equal(scoreForMover(150, "w"), 150);
  assert.equal(scoreForMover(150, "b"), -150);
});

test("evaluation loss is measured from the mover's perspective and never negative", () => {
  // White was +2.00 and is now +0.50: White lost 150 centipawns.
  assert.equal(evaluationLoss(200, 50, "w"), 150);
  // Black was -2.00 (i.e. +2.00 for Black) and the position is now -0.50: Black lost 150.
  assert.equal(evaluationLoss(-200, -50, "b"), 150);
  // A move that improved the position records no loss.
  assert.equal(evaluationLoss(50, 200, "w"), 0);
  assert.equal(evaluationLoss(null, 200, "w"), 0);
});

test("classification uses the published thresholds", () => {
  assert.equal(classify(0), "good");
  assert.equal(classify(LOSS_THRESHOLDS.inaccuracy - 1), "good");
  assert.equal(classify(LOSS_THRESHOLDS.inaccuracy), "inaccuracy");
  assert.equal(classify(LOSS_THRESHOLDS.mistake), "mistake");
  assert.equal(classify(LOSS_THRESHOLDS.blunder), "blunder");
  assert.equal(classify(2000), "blunder");
});

test("equivalent moves are accepted inside the tolerance only", () => {
  assert.equal(isEquivalentMove(100, 100), true);
  assert.equal(isEquivalentMove(100 - EQUIVALENT_MOVE_CP, 100), true);
  assert.equal(isEquivalentMove(100 - EQUIVALENT_MOVE_CP - 1, 100), false);
  assert.equal(isEquivalentMove(null, 100), false);
  assert.equal(isEquivalentMove(100, null), false);
});

test("two mating moves count as equivalent", () => {
  assert.equal(isEquivalentMove(9980, 9900), true);
});

test("UCI moves are formatted for people", () => {
  assert.equal(formatUciMove("e2e4"), "e2 → e4");
  assert.equal(formatUciMove("e7e8q"), "e7 → e8=Q");
  assert.equal(formatUciMove(""), "—");
});

test("accuracy is a share of moves from a real sample, and it refuses a short game", () => {
  const mine = (categories) => categories.map((category) => ({ colour: "w", category }));
  assert.equal(accuracyFor(mine(["good", "good", "blunder"]), "w"), null, "three moves is not a sample");
  const eight = accuracyFor(mine(["good", "good", "good", "good", "good", "good", "mistake", "blunder"]), "w");
  assert.deepEqual(eight, { percent: 75, sample: 8 });
  // The other side's moves never enter the sample.
  const mixed = [
    ...mine(["good", "good", "good", "good", "good", "good", "good", "good"]),
    { colour: "b", category: "blunder" },
  ];
  assert.deepEqual(accuracyFor(mixed, "w"), { percent: 100, sample: 8 });
  assert.equal(accuracyFor(mixed, "b"), null);
  assert.equal(MIN_ACCURACY_MOVES, 8);
});

test("a stored depth is clamped into the range the database accepts", () => {
  assert.equal(storableDepth(undefined), null, "no depth is stored as null, not zero");
  assert.equal(storableDepth(0), null);
  assert.equal(storableDepth(12.4), 12);
  assert.equal(storableDepth(61), 60, "above the live check is clamped, never written raw");
  assert.equal(storableDepth(-3), null);
});
