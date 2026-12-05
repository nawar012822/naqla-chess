import test from "node:test";
import assert from "node:assert/strict";
import { isLessonUnlocked, lessonsCoveredByQuiz } from "../src/features/academy/unlock.ts";

const levels = [{ id: "beginner" }, { id: "intermediate" }, { id: "advanced" }];
const lessons = [
  { id: "a", level: "beginner" }, { id: "b", level: "beginner" }, { id: "c", level: "beginner" },
  { id: "d", level: "intermediate" }, { id: "e", level: "intermediate" },
  { id: "f", level: "advanced" },
];

test("the first lesson is open and the second is not", () => {
  assert.equal(isLessonUnlocked(lessons, lessons[0], []), true);
  assert.equal(isLessonUnlocked(lessons, lessons[1], []), false);
});

test("finishing lessons in order opens the next one only", () => {
  assert.equal(isLessonUnlocked(lessons, lessons[1], ["a"]), true);
  assert.equal(isLessonUnlocked(lessons, lessons[2], ["a"]), false);
  assert.equal(isLessonUnlocked(lessons, lessons[3], ["a", "b"]), false);
});

test("a passed level quiz opens that level, not a later one", () => {
  assert.equal(isLessonUnlocked(lessons, lessons[3], ["quiz:intermediate"]), true);
  assert.equal(isLessonUnlocked(lessons, lessons[5], ["quiz:intermediate"]), false);
  assert.equal(isLessonUnlocked(lessons, lessons[5], ["quiz:advanced"]), true);
});

test("a passed quiz covers every earlier lesson", () => {
  assert.deepEqual(lessonsCoveredByQuiz(lessons, "intermediate", levels), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(lessonsCoveredByQuiz(lessons, "beginner", levels), ["a", "b", "c"]);
});

test("a quiz for a later level also opens earlier lessons that older saved progress never listed", () => {
  const order = ["beginner", "intermediate", "advanced"];
  assert.equal(isLessonUnlocked(lessons, lessons[1], ["quiz:intermediate"], order), true);
  assert.equal(isLessonUnlocked(lessons, lessons[5], ["quiz:intermediate"], order), false);
  assert.equal(isLessonUnlocked(lessons, lessons[1], ["quiz:beginner"], order), true);
  assert.equal(isLessonUnlocked(lessons, lessons[3], ["quiz:beginner"], order), false);
});
