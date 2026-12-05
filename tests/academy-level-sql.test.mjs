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

/** The body of the profile_learning_level view, as written in the migration. */
function viewBody() {
  const at = sql.indexOf("create or replace view public.profile_learning_level");
  assert.ok(at > 0, "the migration must create profile_learning_level");
  return sql.slice(at, sql.indexOf("grant select on public.profile_learning_level"));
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

// This test does not run the view: there is no database in this environment. It guards the mistake that
// made the first version wrong and the contiguity predicate that fixes it, so the file cannot drift back.
// The behaviour itself is proven against the live database with throwaway accounts.
test("the view counts complete levels in a row from level 1, never the highest complete level", () => {
  const body = viewBody();
  const code = body.replace(/--[^\n]*/g, "");
  // The one legitimate max is the upper bound of the series; anything else is the old bug.
  const withoutBound = code.replace(/\(\s*select\s+max\s*\(\s*level_ord\s*\)\s+from\s+public\.academy_lesson_levels\s*\)/gi, "");

  assert.ok(!/max\s*\(/i.test(withoutBound),
    "learning_level must not be a max(): a complete level 3 with a hole in level 2 would read as 3");
  assert.ok(/generate_series/i.test(code), "learning_level must be counted over the level numbers 1..n");
  assert.ok(/level_ord\s*<=\s*n/i.test(code), "the predicate must cover every level up to n, not only level n");
  assert.ok(/not\s+exists/i.test(code), "an incomplete prefix must be excluded");
  assert.ok(/jsonb_array_elements_text/i.test(code), "the rule reads profiles.academy_progress");
  assert.ok(/count\s*\(\s*\*\s*\)/i.test(code), "learning_level is a count of complete prefixes");
  assert.ok(/security_invoker\s*=\s*true/i.test(code), "the view must keep the caller's rules on profiles");
  assert.ok(/grant select on public\.profile_learning_level to authenticated/i.test(sql), "authenticated only");
  assert.ok(!/grant select on public\.profile_learning_level to anon/i.test(sql), "not granted to anon");
});
