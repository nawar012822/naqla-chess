import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";

async function loadPglite() {
  try {
    return (await import("@electric-sql/pglite")).PGlite;
  } catch (error) {
    throw new Error("The dev dependency @electric-sql/pglite is not installed in this checkout. Run `npm install` and try again.", { cause: error });
  }
}
import { restoreInto, createTableSql } from "../scripts/restore-check.mjs";

const sha = (t) => createHash("sha256").update(t).digest("hex");

// Scratch copies hold row data, so remove them when the file finishes.
const scratchDirs = [];
test.after(async () => {
  await Promise.all(scratchDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function fixture() {
  const dir = await mkdtemp(path.join(tmpdir(), "naqla-backup-"));
  await mkdir(path.join(dir, "data"));
  const schema = [{ table_name: "profiles", rls: true, pk: ["id"], columns: [
    { name: "id", type: "uuid", notnull: true }, { name: "name", type: "text", notnull: false },
    { name: "rating", type: "numeric(7,2)", notnull: false }, { name: "extra", type: "jsonb", notnull: false },
    { name: "seen", type: "timestamp with time zone", notnull: false } ] }];
  const rows = [
    { id: "11111111-1111-4111-8111-111111111111", name: "أحمد", rating: 1500.5, extra: { a: [1, 2] }, seen: "2026-12-05T10:00:00+00:00" },
    { id: "22222222-2222-4222-8222-222222222222", name: "B", rating: null, extra: null, seen: null },
  ];
  const files = { "schema.json": JSON.stringify(schema), "data/profiles.json": JSON.stringify(rows) };
  const manifest = { files: {}, rows: { profiles: 2 } };
  for (const [name, text] of Object.entries(files)) {
    await writeFile(path.join(dir, name), text);
    manifest.files[name] = sha(text);
  }
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest));
  scratchDirs.push(dir);
  return { dir, manifest };
}

test("createTableSql builds columns and the primary key", () => {
  const sql = createTableSql({ table_name: "t", pk: ["id"], columns: [{ name: "id", type: "uuid", notnull: true }, { name: "n", type: "text", notnull: false }] });
  assert.equal(sql, 'create table "t" ("id" uuid not null, "n" text, primary key ("id"))');
});

test("a backup restores into an empty scratch database with matching counts", async () => {
  const { dir } = await fixture();
  const db = new (await loadPglite())();
  const result = await restoreInto(db, dir);
  assert.deepEqual(result.problems, []);
  const { rows } = await db.query("select name, rating::float as r from profiles order by name");
  assert.equal(rows.length, 2);
  assert.ok(rows.some((r) => r.name === "أحمد" && r.r === 1500.5));
});

test("a tampered data file is reported", async () => {
  const { dir } = await fixture();
  await writeFile(path.join(dir, "data/profiles.json"), "[]");
  const result = await restoreInto(new (await loadPglite())(), dir);
  assert.ok(result.problems.some((p) => p.startsWith("checksum mismatch")));
  assert.ok(result.problems.some((p) => p.includes("restored 0 rows")));
});
