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

test("academy stats: learning level follows finished levels, and the daily streak counts consecutive days", async () => {
  const { academyStats, streakFrom } = await import("../src/features/academy/stats.ts");
  const { lessons, levels } = await import("../src/content/lessons.ts");
  assert.equal(academyStats([], "2026-12-05").learningLevel, 1);
  const level1 = lessons.filter((l) => l.level === "beginner").map((l) => l.id);
  assert.equal(academyStats(level1, "2026-12-05").learningLevel, 2);
  assert.equal(academyStats(["quiz:rules"], "2026-12-05").learningLevel, 1, "a later quiz alone does not finish level 1");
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
  const { lessons } = await import("../src/content/lessons.ts");
  const finished = lessons.slice(0, 10).map((l) => l.id);
  const a = dailyPractices("2026-12-05", finished).map((p) => p.id);
  const b = dailyPractices("2026-12-05", finished).map((p) => p.id);
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  for (const id of a) assert.ok(finished.includes(id), id + " was not finished");
  assert.notDeepEqual(a, dailyPractices("2026-12-06", finished).map((p) => p.id));
});
