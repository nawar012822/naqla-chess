import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const viewSql = readFileSync(new URL("../docs/migrations/2026-12-05-academy-learning-level-contiguous.sql", import.meta.url), "utf8");
const seedSql = readFileSync(new URL("../docs/migrations/2026-12-05-academy-learning-level.sql", import.meta.url), "utf8");

/** The view statement exactly as it is applied, so this test runs the real SQL and not a copy of the rule. */
export function viewStatement() {
  const start = viewSql.indexOf("create or replace view public.profile_learning_level");
  const end = viewSql.indexOf("\ngrant select");
  return viewSql.slice(start, end).trim();
}

function seedRows() {
  const block = seedSql.slice(seedSql.indexOf("insert into public.academy_lesson_levels"), seedSql.indexOf("on conflict (lesson_id)"));
  return [...block.matchAll(/\('([^']+)', '([^']+)', (\d+)\)/g)].map((m) => ({ id: m[1], level: m[2], ord: Number(m[3]) }));
}

async function scratch() {
  let PGlite;
  try {
    ({ PGlite } = await import("@electric-sql/pglite"));
  } catch (error) {
    throw new Error("The dev dependency @electric-sql/pglite is not installed in this checkout. Run `npm install` and try again.", { cause: error });
  }
  const db = new PGlite();
  await db.exec(`
    create table public.academy_lesson_levels (lesson_id text primary key, level text not null, level_ord integer not null);
    create table public.profiles (id uuid primary key, academy_progress jsonb);
  `);
  const rows = seedRows();
  for (const row of rows) {
    await db.query("insert into public.academy_lesson_levels (lesson_id, level, level_ord) values ($1, $2, $3)", [row.id, row.level, row.ord]);
  }
  await db.exec(viewStatement());
  return { db, rows };
}

const ofLevel = (rows, n) => rows.filter((r) => r.ord === n).map((r) => r.id);

async function levelFor(db, id, progress) {
  await db.query("insert into public.profiles (id, academy_progress) values ($1, $2::jsonb)", [id, JSON.stringify(progress)]);
  const { rows } = await db.query("select lessons_done, learning_level from public.profile_learning_level where user_id = $1", [id]);
  return { lessonsDone: Number(rows[0].lessons_done), level: Number(rows[0].learning_level) };
}

test("the applied view holds the level at the first gap, never above it", async () => {
  const { db, rows } = await scratch();
  const l1 = ofLevel(rows, 1), l2 = ofLevel(rows, 2), l3 = ofLevel(rows, 3);

  // all of level 1 and two of level 2 -> 1
  const half = await levelFor(db, "11111111-1111-4111-8111-111111111111", [...l1, ...l2.slice(0, 2)]);
  assert.equal(half.level, 1);
  assert.equal(half.lessonsDone, l1.length + 2);

  // a gap in level 2 with every level-3 lesson done -> still 1
  const gapped = await levelFor(db, "22222222-2222-4222-8222-222222222222", [...l1, ...l2.slice(1), ...l3]);
  assert.equal(gapped.level, 1);

  // all of levels 1 and 2, nothing of level 3 -> 2
  const twoLevels = await levelFor(db, "33333333-3333-4333-8333-333333333333", [...l1, ...l2]);
  assert.equal(twoLevels.level, 2);

  // all of level 1 and one level-3 lesson -> 1
  const skipped = await levelFor(db, "44444444-4444-4444-8444-444444444444", [...l1, l3[0]]);
  assert.equal(skipped.level, 1);

  // nothing done -> 0
  const empty = await levelFor(db, "55555555-5555-4555-8555-555555555555", []);
  assert.equal(empty.level, 0);
  assert.equal(empty.lessonsDone, 0);

  await db.close();
});

test("progress that is not an array or holds unknown ids does not break the level", async () => {
  const { db, rows } = await scratch();
  const l1 = ofLevel(rows, 1);
  const junk = await levelFor(db, "66666666-6666-4666-8666-666666666666", ["not-a-lesson", ...l1]);
  assert.equal(junk.level, 1);
  assert.equal(junk.lessonsDone, l1.length);
  await db.close();
});
