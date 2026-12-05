import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

async function loadPglite() {
  try {
    return (await import("@electric-sql/pglite")).PGlite;
  } catch (error) {
    throw new Error("The dev dependency @electric-sql/pglite is not installed in this checkout. Run `npm install` and try again.", { cause: error });
  }
}

const sql = readFileSync(new URL("../docs/migrations/2026-12-06-public-learning-level.sql", import.meta.url), "utf8");

const prelude = `
  create role anon; create role authenticated;
  create schema auth;
  grant usage on schema public to anon, authenticated;
  create table public.profiles (id uuid primary key, handle text, email text, academy_progress jsonb, privacy jsonb);
  create view public.profile_learning_level as
    select id as user_id, 7::int as lessons_done, 2::int as learning_level from public.profiles;
  alter table public.profiles enable row level security;
`;

const OWNER = "11111111-1111-1111-1111-111111111111";
const PRIVATE = "22222222-2222-2222-2222-222222222222";
const HIDDEN = "33333333-3333-3333-3333-333333333333";

let shared = null;
async function fresh() {
  if (shared) return shared;
  const db = new (await loadPglite())();
  await db.exec(prelude);
  await db.exec(sql);
  await db.exec(sql);
  await db.exec(`
    insert into public.profiles (id, handle, email, academy_progress, privacy) values
      ('${OWNER}', 'nawar', 'ahmad@example.com', '["l1"]'::jsonb, '{"public":true}'::jsonb),
      ('${PRIVATE}', 'closed', 'closed@example.com', '["l1"]'::jsonb, '{"public":false}'::jsonb),
      ('${HIDDEN}', 'shy', 'shy@example.com', '["l1"]'::jsonb, '{"public":true,"showLearning":false}'::jsonb);
  `);
  shared = db;
  return db;
}

test("a visitor reaching a public profile by handle gets the level and lesson count", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_learning_level($1) as b", ["nawar"]);
  assert.deepEqual(rows[0].b, { handle: "nawar", learning_level: 2, lessons_done: 7 });
});

test("the handle is matched case-insensitively and trimmed", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_learning_level($1) as b", ["  NAWAR "]);
  assert.equal(rows[0].b.learning_level, 2);
});

test("a profile that is not public returns nothing", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_learning_level($1) as b", ["closed"]);
  assert.equal(rows[0].b, null);
});

test("a player who hides their learning progress returns nothing", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_learning_level($1) as b", ["shy"]);
  assert.equal(rows[0].b, null);
});

test("the payload carries no user id, no email and no raw progress", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_learning_level($1) as b", ["nawar"]);
  const body = JSON.stringify(rows[0].b);
  assert.ok(!body.includes(OWNER));
  assert.ok(!body.includes("ahmad@example.com"));
  assert.ok(!body.includes("academy_progress"));
  assert.deepEqual(Object.keys(rows[0].b).sort(), ["handle", "learning_level", "lessons_done"]);
});

test("a visitor still cannot read the private tables, and the level read still works", async () => {
  const db = await fresh();
  await db.exec("set role anon");
  try {
    await assert.rejects(() => db.query("select academy_progress from public.profiles"), /permission denied/i);
    await assert.rejects(() => db.query("select * from public.profile_learning_level"), /permission denied/i);
    const { rows } = await db.query("select public.public_profile_learning_level($1) as b", ["nawar"]);
    assert.equal(rows[0].b.learning_level, 2);
  } finally {
    await db.exec("reset role");
  }
});
