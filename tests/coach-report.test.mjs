import test from "node:test";
import assert from "node:assert/strict";
import { buildReportText, phaseOfPly, summarizePhases } from "../src/features/coach/report.ts";

const move = (ply, category, lossCp, extra = {}) => ({ ply, moveNumber: Math.ceil(ply / 2), color: ply % 2 ? "w" : "b", san: "Nf3", category, lossCp, bestMove: "Nc3", ...extra });

test("phases split at move 10 and move 30", () => {
  assert.equal(phaseOfPly(1), "opening");
  assert.equal(phaseOfPly(20), "opening");
  assert.equal(phaseOfPly(21), "middlegame");
  assert.equal(phaseOfPly(60), "middlegame");
  assert.equal(phaseOfPly(61), "endgame");
});

test("summary counts each category inside its own phase", () => {
  const moves = [move(1, "good", 5), move(3, "blunder", 300), move(21, "mistake", 120), move(23, "good", 10), move(61, "inaccuracy", 60)];
  const [opening, middlegame, endgame] = summarizePhases(moves);
  assert.equal(opening.moves, 2);
  assert.equal(opening.blunders, 1);
  assert.equal(opening.averageLossCp, 153);
  assert.equal(middlegame.mistakes, 1);
  assert.equal(middlegame.moves, 2);
  assert.equal(endgame.inaccuracies, 1);
});

test("report text lists the phases and the critical moves with their best move", () => {
  const labels = { title: "T", phases: { opening: "O", middlegame: "M", endgame: "E" }, moves: "moves", blunders: "blunders", mistakes: "mistakes", inaccuracies: "inaccuracies", averageLoss: "avg", critical: "Critical", best: "best" };
  const text = buildReportText({ white: "W", black: "B", result: "1-0", moves: [move(3, "blunder", 250), move(5, "good", 5)], labels });
  assert.ok(text.includes("W - B  1-0"));
  assert.ok(text.includes("O: 2 moves, blunders 1"));
  assert.ok(text.includes("2. Nf3 (blunder, -2.50) · best: Nc3"));
  assert.ok(!text.includes("good,"));
});
