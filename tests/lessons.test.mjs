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
