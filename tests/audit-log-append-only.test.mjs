import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const sql = readFileSync(new URL("../docs/migrations/2026-12-06-audit-log-append-only.sql", import.meta.url), "utf8");

// The handover says the audit trail is append-only. That sentence is only true if the database
// refuses to lose a row, whoever asks, so this proves both directions: a delete is refused and an
// insert still works. It also proves the guard survives a second run of the migration, because a
// migration that fails on re-apply is one nobody dares run again.

async function fresh() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create table public.audit_log (
      id bigserial primary key,
      actor_id uuid,
      action text not null,
      detail jsonb
    );
  `);
  await db.exec(sql);
  return db;
}

test("a delete is refused and an insert still works", async (t) => {
  const db = await fresh();
  t.after(() => db.close());

  await db.exec("insert into public.audit_log (action, detail) values ('puzzle.created', '{\"id\":\"p-1\"}')");
  await db.exec("insert into public.audit_log (action) values ('tournament.create')");
  const before = (await db.query("select count(*)::int as n from public.audit_log")).rows[0].n;
  assert.equal(before, 2);

  await assert.rejects(db.exec("delete from public.audit_log"), /append-only|insufficient_privilege/);
  await assert.rejects(db.exec("delete from public.audit_log where id = 1"), /append-only|insufficient_privilege/);

  const after = (await db.query("select count(*)::int as n from public.audit_log")).rows[0].n;
  assert.equal(after, 2, "no row may be lost to a refused delete");

  // Reads are untouched, so the staff list still works.
  const rows = (await db.query("select action from public.audit_log order by id")).rows;
  assert.deepEqual(rows.map((r) => r.action), ["puzzle.created", "tournament.create"]);
});

test("a truncate is refused too", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  await db.exec("insert into public.audit_log (action) values ('setting_changed')");
  await assert.rejects(db.exec("truncate public.audit_log"), /append-only|insufficient_privilege/);
  const n = (await db.query("select count(*)::int as n from public.audit_log")).rows[0].n;
  assert.equal(n, 1);
});

test("the guard can be lifted on purpose, and running the migration twice is safe", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  await db.exec(sql); // second run must not fail
  await db.exec("insert into public.audit_log (action) values ('role.set')");

  await db.exec("alter table public.audit_log disable trigger audit_log_no_delete");
  await db.exec("delete from public.audit_log");
  const n = (await db.query("select count(*)::int as n from public.audit_log")).rows[0].n;
  assert.equal(n, 0, "the documented escape hatch must actually work, or a restore cannot empty the table");

  await db.exec("alter table public.audit_log enable trigger audit_log_no_delete");
  await db.exec("insert into public.audit_log (action) values ('user_warned')");
  await assert.rejects(db.exec("delete from public.audit_log"), /append-only|insufficient_privilege/);
});
