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

const sql = readFileSync(new URL("../docs/migrations/2026-12-05-client-errors.sql", import.meta.url), "utf8");

// Minimal stand-ins for what Supabase provides, so the real migration runs unchanged.
const prelude = `
  create role anon; create role authenticated;
  create schema auth;
  create table is_admin_flag (v boolean);
  insert into is_admin_flag values (false);
  create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
  create function public.has_role(roles text[]) returns boolean language sql stable as $$ select v from is_admin_flag limit 1 $$;
  grant usage on schema public to anon, authenticated;
`;

async function fresh() {
  const db = new (await loadPglite())();
  await db.exec(prelude);
  await db.exec(sql);
  await db.exec(sql); // running it twice must be harmless
  return db;
}

test("reports are stored, truncated, and repeats count up instead of adding rows", async () => {
  const db = await fresh();
  await db.query("select report_client_error($1,$2,$3,$4,$5)", ["x".repeat(900), "stack", "/play?token=secret", "b1", "ua"]);
  await db.query("select report_client_error($1,$2,$3,$4,$5)", ["x".repeat(900), "stack", "/play", "b1", "ua"]);
  const { rows } = await db.query("select message, route, seen_count from client_errors");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].message.length, 500);
  assert.equal(rows[0].route, "/play", "the query string is dropped");
  assert.equal(rows[0].seen_count, 2);
});

test("the flood brake stops more than 30 reports a minute", async () => {
  const db = await fresh();
  for (let i = 0; i < 45; i++) await db.query("select report_client_error($1,null,'/',null,null)", [`error ${i}`]);
  const { rows } = await db.query("select count(*)::int as n from client_errors");
  assert.equal(rows[0].n, 30);
});

test("the browser roles cannot read or write the table directly", async () => {
  const db = await fresh();
  await db.exec("set role anon");
  await assert.rejects(db.query("select * from client_errors"), /permission denied/);
  await assert.rejects(db.query("insert into client_errors (route, message) values ('/', 'x')"), /permission denied/);
  await db.exec("reset role");
});

test("only staff can list or clear errors", async () => {
  const db = await fresh();
  await db.query("select report_client_error('boom','s','/a','b','u')");
  await db.exec("set role authenticated");
  assert.equal((await db.query("select admin_client_errors() as r")).rows[0].r.length, 0);
  assert.equal((await db.query("select admin_clear_client_errors() as n")).rows[0].n, 0);
  await db.exec("reset role");
  await db.exec("update is_admin_flag set v = true");
  await db.exec("set role authenticated");
  const list = (await db.query("select admin_client_errors() as r")).rows[0].r;
  assert.equal(list.length, 1);
  assert.equal(list[0].message, "boom");
  assert.equal((await db.query("select admin_clear_client_errors() as n")).rows[0].n, 1);
  await db.exec("reset role");
});
