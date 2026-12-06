import test from "node:test";
import assert from "node:assert/strict";
import { lessons, levels } from "../src/content/lessons.ts";
import {
  REVIEW_EVERY,
  gateForLesson,
  nextStepAfter,
  positionOf,
  quizMarker,
  reviewCheckpointsFor,
  reviewQuiz,
} from "../src/features/academy/sequence.ts";

const checkpoints = reviewCheckpointsFor(lessons);

/** A review stands after every tenth lesson, and nowhere else. */
test("reviews sit after every tenth lesson, and never after the last block", () => {
  assert.equal(REVIEW_EVERY, 10);
  assert.deepEqual(checkpoints.map((checkpoint) => checkpoint.after), [10, 20, 30, 40]);
  assert.deepEqual(checkpoints.map((checkpoint) => checkpoint.id), ["review:10", "review:20", "review:30", "review:40"]);
  assert.deepEqual(checkpoints.map((checkpoint) => [checkpoint.from, checkpoint.to]), [[1, 10], [11, 20], [21, 30], [31, 40]]);
  // 44 lessons end in a block of four, and nothing comes after it to unlock, so it carries no review.
  assert.equal(checkpoints.at(-1).after < lessons.length, true);
  assert.deepEqual(reviewCheckpointsFor(lessons.slice(0, 30)).map((checkpoint) => checkpoint.after), [10, 20]);
  assert.deepEqual(reviewCheckpointsFor(lessons.slice(0, 10)), [], "a sequence of exactly ten has nothing behind the review");
});

test("a lesson is open unless an unpassed review stands before it", () => {
  const at = (position) => lessons[position - 1];
  assert.equal(gateForLesson(lessons, at(1), [], checkpoints), null, "the first lesson is open");
  assert.equal(gateForLesson(lessons, at(10), [], checkpoints), null, "the tenth lesson is still inside the first block");
  assert.equal(gateForLesson(lessons, at(11), [], checkpoints)?.id, "review:10", "lesson 11 waits for the first review");
  assert.equal(gateForLesson(lessons, at(11), ["review:10"], checkpoints), null);
  assert.equal(gateForLesson(lessons, at(21), ["review:10"], checkpoints)?.id, "review:20");
  assert.equal(gateForLesson(lessons, at(21), ["review:10", "review:20"], checkpoints), null);
  assert.equal(gateForLesson(lessons, at(44), ["review:10", "review:20", "review:30"], checkpoints)?.id, "review:40");
});

test("lessons inside one block are open to each other: no gate between lesson 1 and lesson 10", () => {
  for (let position = 1; position <= 10; position += 1) {
    assert.equal(gateForLesson(lessons, lessons[position - 1], [], checkpoints), null, "lesson " + position);
  }
});

test("a lesson already finished is never locked again by a review", () => {
  const eleventh = lessons[10];
  assert.equal(gateForLesson(lessons, eleventh, [eleventh.id], checkpoints), null);
  assert.equal(gateForLesson(lessons, eleventh, [], checkpoints)?.id, "review:10");
});

test("the next step after a lesson is the next lesson, the next level, or the end", () => {
  const after = (id, completed = []) => nextStepAfter(lessons, id, completed, checkpoints);
  const first = after("board");
  assert.equal(first.target.kind, "lesson");
  assert.equal(first.target.lesson.id, "capture", "the second lesson on screen is the second lesson in the catalog");
  assert.equal(first.gate, null);

  const tenth = after("mate");
  assert.equal(tenth.target.lesson.id, "stalemate");
  assert.equal(tenth.gate?.id, "review:10", "the review stands between lesson 10 and lesson 11");
  assert.equal(after("mate", ["review:10"]).gate, null);

  const levelEnd = after("pawn");
  assert.equal(levelEnd.target.kind, "level", "the last lesson of level 1 offers level 2");
  assert.equal(levelEnd.target.level.id, "rules");
  assert.equal(levelEnd.target.lesson.id, "check");

  assert.equal(after(lessons.at(-1).id).target.kind, "end", "the last lesson of the last level ends the academy");
  assert.equal(after("not-a-lesson"), null);
});

test("a review asks five of the ten lessons it covers, and only those", () => {
  for (const checkpoint of checkpoints) {
    const quiz = reviewQuiz(checkpoint, lessons);
    assert.equal(quiz.questions.length, 5, checkpoint.id);
    const covered = lessons.slice(checkpoint.from - 1, checkpoint.to);
    for (const question of quiz.questions) {
      assert.ok(covered.some((lesson) => lesson.practice === question), "a review question came from outside its ten lessons");
    }
    assert.ok(quiz.title["ar-EG"].includes(String(checkpoint.from)));
    assert.ok(quiz.title["ar-EG"].includes(String(checkpoint.to)));
    assert.equal(new Set(quiz.questions).size, quiz.questions.length, "no lesson is asked twice in one review");
  }
});

test("positions count from one and follow the catalog order", () => {
  assert.equal(positionOf(lessons, "board"), 1);
  assert.equal(positionOf(lessons, "capture"), 2);
  assert.equal(positionOf(lessons, "safecapture"), lessons.length);
  assert.equal(positionOf(lessons, "not-a-lesson"), 0);
});

test("academy stats: a level counts as complete on its lessons, never on a passed quiz", async () => {
  const { academyStats, streakFrom } = await import("../src/features/academy/stats.ts");
  assert.equal(academyStats([], "2026-12-05").learningLevel, 1);
  const level1 = lessons.filter((l) => l.level === "beginner").map((l) => l.id);
  const firstLevel = academyStats(level1, "2026-12-05");
  assert.equal(firstLevel.learningLevel, 2);
  assert.deepEqual(firstLevel.levelsCompleted, ["beginner"]);
  const quizOnly = academyStats([quizMarker("beginner")], "2026-12-05");
  assert.equal(quizOnly.lessonsDone, 0, "a passed quiz marks no lesson as done");
  assert.deepEqual(quizOnly.levelsCompleted, [], "a passed quiz cannot finish a level");
  assert.equal(quizOnly.learningLevel, 1);
  const everything = lessons.map((l) => l.id);
  const top = academyStats(everything, "2026-12-05");
  assert.equal(top.learningLevel, levels.length);
  assert.equal(top.lessonsDone, lessons.length);
  assert.equal(streakFrom(["2026-12-03", "2026-12-04", "2026-12-05"], "2026-12-05"), 3);
  assert.equal(streakFrom(["2026-12-03", "2026-12-04"], "2026-12-05"), 2, "yesterday still counts until today is over");
  assert.equal(streakFrom(["2026-12-01"], "2026-12-05"), 0);
  assert.equal(streakFrom(["2026-11-30", "2026-12-01"], "2026-12-01"), 2, "streaks cross month ends");
});

test("daily challenge: three questions from finished lessons, stable for a date, never from unfinished ones", async () => {
  const { dailyPractices } = await import("../src/features/academy/daily.ts");
  const finished = lessons.slice(0, 10).map((l) => l.id);
  const a = dailyPractices("2026-12-05", finished).map((p) => p.id);
  const b = dailyPractices("2026-12-05", finished).map((p) => p.id);
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  for (const id of a) assert.ok(finished.includes(id), id + " was not finished");
  assert.notDeepEqual(a, dailyPractices("2026-12-06", finished).map((p) => p.id));
});
