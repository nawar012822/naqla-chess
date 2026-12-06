import test from "node:test";
import assert from "node:assert/strict";
import { levels, lessons } from "../src/content/lessons.ts";
import { learningPaths, lessonsInPath, pathForLesson, pathsForLevel } from "../src/content/paths.ts";

test("the academy has the fifteen learning paths the spec names", () => {
  assert.equal(learningPaths.length, 15);
  const ids = learningPaths.map((path) => path.id);
  assert.equal(new Set(ids).size, 15, "path ids must be unique");
  const titles = learningPaths.map((path) => path.title["ar-EG"]);
  assert.equal(new Set(titles).size, 15, "two paths share an Arabic title");
});

test("every path carries lessons, and every lesson sits in exactly one path", () => {
  const placed = new Map();
  for (const path of learningPaths) {
    assert.ok(path.lessons.length > 0, path.id + " has no lessons");
    assert.equal(new Set(path.lessons).size, path.lessons.length, path.id + " lists a lesson twice");
    for (const id of path.lessons) {
      assert.ok(!placed.has(id), id + " is in " + placed.get(id) + " and " + path.id);
      placed.set(id, path.id);
    }
  }
  for (const lesson of lessons) {
    assert.ok(placed.has(lesson.id), lesson.id + " is in no learning path");
  }
  assert.equal(placed.size, lessons.length);
});

test("a path only holds lessons from its own level", () => {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  for (const path of learningPaths) {
    for (const id of path.lessons) {
      const lesson = byId.get(id);
      assert.ok(lesson, path.id + " lists a lesson that does not exist: " + id);
      assert.equal(lesson.level, path.level, path.id + " holds " + id + " from level " + lesson.level);
    }
  }
});

test("every level shows at least one path, and paths resolve in order", () => {
  for (const level of levels) {
    const inLevel = pathsForLevel(level.id);
    assert.ok(inLevel.length > 0, "level " + level.id + " has no learning path");
    for (const path of inLevel) {
      assert.equal(path.level, level.id);
      const resolved = lessonsInPath(path, lessons);
      assert.equal(resolved.length, path.lessons.length, path.id + " lost a lesson while resolving");
      assert.deepEqual(resolved.map((lesson) => lesson.id), path.lessons, path.id + " resolved out of order");
      for (const lesson of resolved) assert.equal(pathForLesson(lesson.id).id, path.id);
    }
  }
});

test("every path explains itself in both languages", () => {
  for (const path of learningPaths) {
    for (const locale of ["ar-EG", "en"]) {
      assert.ok(path.title[locale] && path.title[locale].length > 3, path.id + " needs a " + locale + " title");
      assert.ok(path.goal[locale] && path.goal[locale].length > 10, path.id + " needs a " + locale + " goal");
    }
    assert.ok(path.icon.length > 0, path.id + " needs an icon");
  }
});

test("a hidden lesson leaves its path shorter but not broken", () => {
  const path = learningPaths.find((entry) => entry.lessons.length > 1);
  const without = lessons.filter((lesson) => lesson.id !== path.lessons[0]);
  const resolved = lessonsInPath(path, without);
  assert.equal(resolved.length, path.lessons.length - 1);
  assert.ok(!resolved.some((lesson) => lesson.id === path.lessons[0]));
  assert.deepEqual(lessonsInPath(path, lessons).map((lesson) => lesson.id), path.lessons);
});
