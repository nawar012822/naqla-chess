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

const sql = readFileSync(new URL("../docs/migrations/2026-12-06-public-badges.sql", import.meta.url), "utf8");

// Stand-ins for what Supabase provides, so the real migration runs unchanged.
const prelude = `
  create role anon; create role authenticated;
  create schema auth;
  grant usage on schema public to anon, authenticated;
  create table public.profiles (
    id uuid primary key,
    handle text,
    display_name text,
    email text,
    academy_progress jsonb,
    privacy jsonb
  );
  create table public.user_roles (user_id uuid, role text);
  alter table public.profiles enable row level security;
  alter table public.user_roles enable row level security;
`;

const OWNER = "11111111-1111-1111-1111-111111111111";
const PLAYER = "22222222-2222-2222-2222-222222222222";

let shared = null;
async function fresh() {
  if (shared) return shared;
  const db = new (await loadPglite())();
  await db.exec(prelude);
  await db.exec(sql);
  await db.exec(sql); // running it twice must be harmless
  await db.exec(`
    insert into public.profiles (id, handle, display_name, email, academy_progress, privacy) values
      ('${OWNER}', 'nawar', 'أحمد', 'ahmad@example.com', '["l1","quiz:l1"]'::jsonb, '{"public":true}'::jsonb),
      ('${PLAYER}', 'hidden', 'مخفي', 'hidden@example.com', '["l1"]'::jsonb, '{"public":false}'::jsonb);
    insert into public.user_roles (user_id, role) values
      ('${OWNER}', 'owner'), ('${PLAYER}', 'moderator');
  `);
  shared = db;
  return db;
}

test("a visitor reaching a profile by handle can read the staff badge", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_badges($1) as b", ["nawar"]);
  assert.deepEqual(rows[0].b, { handle: "nawar", roles: ["owner"] });
});

test("the handle is matched case-insensitively and trimmed, like public_profile", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_badges($1) as b", ["  NAWAR "]);
  assert.deepEqual(rows[0].b.roles, ["owner"]);
});

test("a profile the owner has not made public shows no badge", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_badges($1) as b", ["hidden"]);
  assert.equal(rows[0].b, null);
});

test("an unknown handle returns nothing", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_badges($1) as b", ["nobody"]);
  assert.equal(rows[0].b, null);
});

test("the badge read carries no email, no academy progress and no user id", async () => {
  const db = await fresh();
  const { rows } = await db.query("select public.public_profile_badges($1) as b", ["nawar"]);
  const body = JSON.stringify(rows[0].b);
  assert.ok(!body.includes("ahmad@example.com"));
  assert.ok(!body.includes(OWNER));
  assert.ok(!body.includes("academy"));
  assert.deepEqual(Object.keys(rows[0].b).sort(), ["handle", "roles"]);
});

test("a visitor still cannot read the private tables directly", async () => {
  const db = await fresh();
  await db.exec("set role anon");
  try {
    await assert.rejects(() => db.query("select email, academy_progress from public.profiles"), /permission denied/i);
    await assert.rejects(() => db.query("select * from public.user_roles"), /permission denied/i);
    // the badge read itself still works for the same visitor
    const { rows } = await db.query("select public.public_profile_badges($1) as b", ["nawar"]);
    assert.deepEqual(rows[0].b.roles, ["owner"]);
  } finally {
    await db.exec("reset role");
  }
});
