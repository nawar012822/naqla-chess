import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { lessons } from "../src/content/lessons.ts";

test("every lesson has an id, both languages and a practice position", () => {
  const ids = new Set();
  for (const lesson of lessons) {
    assert.ok(lesson.id && !ids.has(lesson.id), "duplicate or empty id: " + lesson.id);
    ids.add(lesson.id);
    assert.ok(lesson.title["ar-EG"] && lesson.title.en);
    assert.ok(lesson.goal["ar-EG"] && lesson.goal.en);
    assert.ok(lesson.points["ar-EG"].length >= 3 && lesson.points.en.length >= 3);
    assert.ok(lesson.practice.prompt["ar-EG"] && lesson.practice.hint.en);
  }
});

test("every practice position is legal and every answer is the move it claims", () => {
  for (const lesson of lessons) {
    const start = new Chess(lesson.practice.fen);
    assert.ok(start.moves().length > 0, lesson.id + ": no legal moves");
    for (const solution of lesson.practice.solutions) {
      const probe = new Chess(lesson.practice.fen);
      const played = probe.move(solution);
      assert.equal(played.san.replace(/[+#]/g, ""), solution.replace(/[+#]/g, ""), lesson.id + ": " + solution);
      if (lesson.practice.expect === "check") assert.ok(probe.isCheck(), lesson.id + ": " + solution + " should check");
      if (lesson.practice.expect === "mate") assert.ok(probe.isCheckmate(), lesson.id + ": " + solution + " should mate");
      if (lesson.practice.expect === "promotion") assert.ok(played.promotion, lesson.id + ": " + solution + " should promote");
      if (lesson.practice.expect === "enpassant") assert.ok(played.flags.includes("e"), lesson.id + ": " + solution + " should capture en passant");
      if (lesson.practice.expect === "pin") {
        assert.ok(lesson.practice.pins, lesson.id + ": a pin lesson must name the pinned square");
        assert.equal(probe.moves({ square: lesson.practice.pins }).length, 0, lesson.id + ": the piece on " + lesson.practice.pins + " must be frozen");
      }
    }
  }
});

test("the mate lesson mates and the fork lesson forks", () => {
  const mate = lessons.find((lesson) => lesson.id === "mate");
  const probe = new Chess(mate.practice.fen);
  probe.move(mate.practice.solutions[0]);
  assert.ok(probe.isCheckmate());
  const fork = lessons.find((lesson) => lesson.id === "fork");
  const forkBoard = new Chess(fork.practice.fen);
  forkBoard.move(fork.practice.solutions[0]);
  assert.ok(forkBoard.isCheck(), "the fork must check the king");
});

test("the check lesson is a check but not a mate, and the double check is a real double check", () => {
  const check = lessons.find((lesson) => lesson.id === "check");
  const checkBoard = new Chess(check.practice.fen);
  checkBoard.move(check.practice.solutions[0]);
  assert.ok(checkBoard.isCheck() && !checkBoard.isCheckmate(), "the check lesson must stay a check");

  const double = lessons.find((lesson) => lesson.id === "discovered");
  const doubleBoard = new Chess(double.practice.fen);
  const played = doubleBoard.move(double.practice.solutions[0]);
  assert.ok(doubleBoard.isCheck(), "the double check lesson must check");
  const attackers = doubleBoard.attackers("g8", "w");
  assert.ok(attackers.includes("f6"), "the knight itself must give check");
  assert.ok(attackers.includes("g1"), "the rook must give check through the vacated square");
  assert.equal(played.san, "Nf6+");
});
