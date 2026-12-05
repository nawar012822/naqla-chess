import test from "node:test";
import assert from "node:assert/strict";
import { buildReportText, phaseOfPly, summarizePhases } from "../src/features/coach/report.ts";
import { sanLine, sanMove } from "../src/features/coach/san.ts";
import { formatLossPawns, isMateLoss, MATE_LOSS_CP } from "../src/lib/analysis.ts";

const labels = { title: "T", phases: { opening: "O", middlegame: "M", endgame: "E" }, moves: "moves", blunders: "blunders", mistakes: "mistakes", inaccuracies: "inaccuracies", averageLoss: "avg", critical: "Critical", best: "best", categories: { blunder: "blunder", mistake: "mistake", inaccuracy: "inaccuracy", good: "good" }, mateLoss: "mate", line: "line" };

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
  const text = buildReportText({ white: "W", black: "B", result: "1-0", moves: [move(3, "blunder", 250), move(5, "good", 5)], labels });
  assert.ok(text.includes("W - B  1-0"));
  assert.ok(text.includes("O: 2 moves, blunders 1"));
  assert.ok(text.includes("2. Nf3 (blunder, -2.50) · best: Nc3"));
  assert.ok(!text.includes("good,"));
});

test("a mate swing is counted, not averaged into pawn numbers", () => {
  const moves = [move(1, "blunder", MATE_LOSS_CP), move(3, "blunder", 200), move(5, "good", 10)];
  const [opening] = summarizePhases(moves);
  assert.equal(opening.mateLosses, 1);
  assert.equal(opening.averageLossCp, 105);
  const text = buildReportText({ white: "W", black: "B", result: "*", moves, labels });
  assert.ok(text.includes("mate 1"), "the phase line names the mate swing");
  assert.ok(text.includes("(blunder, mate)"), "the critical line names the mate swing");
  assert.ok(!text.includes("109.00") && !text.includes("-100.00"), "no fake pawn count for a mate");
});

test("loss formatting never prints a mate as pawns", () => {
  assert.equal(isMateLoss(MATE_LOSS_CP), true);
  assert.equal(formatLossPawns(MATE_LOSS_CP), "—");
  assert.equal(formatLossPawns(250), "2.50");
});

test("engine moves are shown in readable notation and a bad line stops safely", () => {
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  assert.equal(sanMove(start, "g1f3"), "Nf3");
  assert.deepEqual(sanLine(start, ["e2e4", "e7e5", "g1f3", "b8c6"]), ["e4", "e5", "Nf3", "Nc6"]);
  assert.deepEqual(sanLine(start, ["e2e4", "e2e4"]), ["e4"], "an illegal follow-up ends the line");
  assert.equal(sanMove(start, "zzzz"), "—");
});
