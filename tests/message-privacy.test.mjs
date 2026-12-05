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

const sql = readFileSync(new URL("../docs/migrations/2026-12-06-message-privacy.sql", import.meta.url), "utf8");

const prelude = `
  create role authenticated; create schema auth;
  grant usage on schema public to authenticated;
  create table public.profiles (id uuid primary key, display_name text);
  create table public.profile_privacy (
    user_id uuid primary key,
    allow_challenges text not null default 'friends'
  );
  create table public.user_blocks (blocker_id uuid, blocked_id uuid);
  create table public.friendships (user_a uuid, user_b uuid);
  create function public.is_blocked(a uuid, b uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.user_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
  $$;
  create function public.are_friends(a uuid, b uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.friendships where (user_a = least(a,b) and user_b = greatest(a,b)));
  $$;
`;

const ME = "11111111-1111-1111-1111-111111111111";
const FRIEND = "22222222-2222-2222-2222-222222222222";
const STRANGER = "33333333-3333-3333-3333-333333333333";

let shared = null;
async function fresh() {
  if (shared) return shared;
  const db = new (await loadPglite())();
  await db.exec(prelude);
  await db.exec(sql);
  await db.exec(sql); // re-running must be harmless
  await db.exec(`
    insert into public.friendships (user_a, user_b) values ('${ME}', '${FRIEND}');
    insert into public.profile_privacy (user_id) values ('${ME}'), ('${FRIEND}'), ('${STRANGER}');
  `);
  shared = db;
  return db;
}

const canTalk = async (db, from, to) => (await db.query("select public.dm_can_talk($1,$2) as ok", [from, to])).rows[0].ok;

test("friends only is the default, and a stranger cannot message", async () => {
  const db = await fresh();
  assert.equal(await canTalk(db, STRANGER, ME), false);
});

test("a friend can message while the setting is friends only", async () => {
  const db = await fresh();
  assert.equal(await canTalk(db, FRIEND, ME), true);
});

test("everyone lets a stranger message, and only in the direction the setting allows", async () => {
  const db = await fresh();
  await db.query("update public.profile_privacy set allow_messages = 'anyone' where user_id = $1", [ME]);
  assert.equal(await canTalk(db, STRANGER, ME), true, "a stranger may now message me");
  assert.equal(await canTalk(db, ME, STRANGER), false, "my setting says nothing about who I may message");
  await db.query("update public.profile_privacy set allow_messages = 'friends' where user_id = $1", [ME]);
});

test("nobody closes messages even to friends", async () => {
  const db = await fresh();
  await db.query("update public.profile_privacy set allow_messages = 'nobody' where user_id = $1", [ME]);
  assert.equal(await canTalk(db, FRIEND, ME), false);
  await db.query("update public.profile_privacy set allow_messages = 'friends' where user_id = $1", [ME]);
});

test("a block beats everyone: neither side can message, in either direction", async () => {
  const db = await fresh();
  await db.query("update public.profile_privacy set allow_messages = 'anyone' where user_id in ($1,$2)", [ME, STRANGER]);
  await db.query("insert into public.user_blocks (blocker_id, blocked_id) values ($1,$2)", [ME, STRANGER]);
  assert.equal(await canTalk(db, STRANGER, ME), false, "the blocked side cannot write to the blocker");
  assert.equal(await canTalk(db, ME, STRANGER), false, "and the blocker cannot write either");
  await db.query("delete from public.user_blocks");
});

test("a player with no privacy row is treated as friends only", async () => {
  const db = await fresh();
  await db.query("delete from public.profile_privacy where user_id = $1", [ME]);
  assert.equal(await canTalk(db, STRANGER, ME), false);
  assert.equal(await canTalk(db, FRIEND, ME), true);
  await db.query("insert into public.profile_privacy (user_id) values ($1)", [ME]);
});

test("the setting cannot be set to a value the database does not understand", async () => {
  const db = await fresh();
  await assert.rejects(
    () => db.query("update public.profile_privacy set allow_messages = 'sometimes' where user_id = $1", [ME]),
    /violates check constraint/i,
  );
});
