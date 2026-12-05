import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lessons, levels } from "../src/content/lessons.ts";

const sql = readFileSync(new URL("../docs/migrations/2026-12-05-academy-learning-level.sql", import.meta.url), "utf8");

/** The seed rows of academy_lesson_levels, read straight out of the migration. */
function seeded() {
  const block = sql.slice(sql.indexOf("insert into public.academy_lesson_levels"), sql.indexOf("on conflict (lesson_id)"));
  return [...block.matchAll(/\('([^']+)', '([^']+)', (\d+)\)/g)].map((m) => ({ id: m[1], level: m[2], ord: Number(m[3]) }));
}

test("the SQL seed matches the lesson catalog exactly", () => {
  const rows = seeded();
  assert.equal(rows.length, lessons.length, "the seed must carry every lesson");
  const ord = Object.fromEntries(levels.map((level, i) => [level.id, i + 1]));
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const lesson of lessons) {
    const row = byId.get(lesson.id);
    assert.ok(row, "missing from the seed: " + lesson.id);
    assert.equal(row.level, lesson.level, lesson.id + " level");
    assert.equal(row.ord, ord[lesson.level], lesson.id + " level_ord");
  }
});

/** The rule the view applies, written once here so the two scenarios can be checked without a database. */
function levelFor(done, rows = seeded()) {
  const ids = new Set(done);
  const orders = [...new Set(rows.map((row) => row.ord))].sort((a, b) => a - b);
  let reached = 0;
  for (const ord of orders) {
    const all = rows.filter((row) => row.ord === ord);
    if (all.every((row) => ids.has(row.id))) reached = ord;
    else break;
  }
  return { lessonsDone: rows.filter((row) => ids.has(row.id)).length, learningLevel: reached };
}

test("a partial progress array lands on the level it finished, and a gap in level 2 stops it there", () => {
  const rows = seeded();
  const ofLevel = (n) => rows.filter((row) => row.ord === n).map((row) => row.id);

  // everything of level 1 and half of level 2
  const half = [...ofLevel(1), ...ofLevel(2).slice(0, 2)];
  const partial = levelFor(half);
  assert.equal(partial.learningLevel, 1, "a half-finished level 2 is level 1");
  assert.equal(partial.lessonsDone, ofLevel(1).length + 2);

  // every level 1 and 3 lesson, but level 2 has a hole: still level 1
  const gapped = [...ofLevel(1), ...ofLevel(2).slice(1), ...ofLevel(3)];
  const result = levelFor(gapped);
  assert.equal(result.learningLevel, 1, "a gap in level 2 holds the level at 1 even with level 3 done");
  assert.equal(result.lessonsDone, ofLevel(1).length + ofLevel(2).length - 1 + ofLevel(3).length);

  // everything done: the top level
  assert.equal(levelFor(rows.map((row) => row.id)).learningLevel, levels.length);
  // nothing done: zero, not a fake level
  assert.equal(levelFor([]).learningLevel, 0);
  // quiz and daily markers are not lessons and must not count
  assert.equal(levelFor(["quiz:rules", "daily:2026-12-05"]).learningLevel, 0);
});
