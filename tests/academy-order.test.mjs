import test from "node:test";
import assert from "node:assert/strict";
import { levels, lessons } from "../src/content/lessons.ts";
import { lessonsInPath, pathsForLevel } from "../src/content/paths.ts";

/**
 * The academy has one order, and it is the order the page draws: level by level, and inside a level
 * the order of its learning paths. Everything else leans on it - "the next lesson", the ten-lesson
 * reviews, and what a finished lesson offers - so a catalog that drifts from the paths would move
 * the wrong lesson forward and group the wrong ten. This test is the thing that stops that.
 */
function displayOrder() {
  const order = [];
  for (const level of levels) {
    for (const path of pathsForLevel(level.id)) {
      for (const lesson of lessonsInPath(path, lessons)) order.push(lesson.id);
    }
  }
  return order;
}

test("the lesson catalog is in the order the academy shows", () => {
  assert.deepEqual(lessons.map((lesson) => lesson.id), displayOrder());
});

test("each level is one unbroken run of the catalog, in level order", () => {
  const seen = [];
  for (const lesson of lessons) {
    if (seen.at(-1) !== lesson.level) seen.push(lesson.level);
  }
  assert.deepEqual(seen, levels.map((level) => level.id), "a level that reappears later would split its lessons in two");
});

test("every lesson number is its position in the catalog", () => {
  lessons.forEach((lesson, index) => {
    assert.equal(lesson.index, String(index + 1).padStart(2, "0"), lesson.id);
  });
});
